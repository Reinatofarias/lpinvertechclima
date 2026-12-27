import "server-only";
import type postgres from "postgres";
import { TIPOS_SERVICO } from "./ordens";

// Serviço concluído → data da última limpeza dos aparelhos → Lembretes de limpeza.
// Cliente sem aparelho cadastrado ganha um "automático", só para ser lembrado. Ele some quando
// alguém cadastra o aparelho de verdade, e vira um aparelho comum se for editado.

type Tx = postgres.TransactionSql;

const TIPOS = TIPOS_SERVICO.filter((t) => t.atualizaManutencao).map((t) => t.nome);
const OBS = "Criado sozinho pelo serviço concluído, para o lembrete de limpeza. Edite para completar os dados.";

/** Dia do serviço: o escolhido na conclusão (a garantia conta a partir dele) ou o dia em que foi concluído. */
const diaDoServico = (tx: Tx) =>
  tx`coalesce(case when o.garantia_dias > 0 then o.garantia_ate - o.garantia_dias end, (o.concluido_em at time zone 'America/Araguaina')::date)`;

/** Conta para o lembrete: pelo tipo do serviço ou por ter limpeza entre os itens (ex.: conserto + higienização). */
const contaComoLimpeza = (tx: Tx) =>
  tx`(o.tipo_servico = any(${TIPOS}) or exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(o.itens) = 'array' then o.itens else '[]'::jsonb end) i
    where i->>'descricao' ~* 'higieniz|limpeza'))`;

async function marcar(tx: Tx, ids: number[], tipo: string, data: string) {
  await tx`
    update equipamentos set ultima_manutencao = greatest(ultima_manutencao, ${data}::date), lembrete_enviado_em = null,
      instalado_em = ${tipo === "Instalação" ? tx`coalesce(instalado_em, ${data}::date)` : tx`instalado_em`}
    where id = any(${ids})`;
}

/** Deixa o aparelho automático do cliente igual ao último serviço concluído (cria, corrige ou apaga). */
export async function acertarAutomatico(tx: Tx, clienteId: number) {
  const [{ real }] = await tx<{ real: boolean }[]>`
    select exists(select 1 from equipamentos where cliente_id = ${clienteId} and ativo and not automatico) as real`;
  const [s] = await tx<{ ultima: string | null; instalado: string | null }[]>`
    select to_char(max(${diaDoServico(tx)}), 'YYYY-MM-DD') as ultima,
      to_char(max(${diaDoServico(tx)}) filter (where o.tipo_servico = 'Instalação'), 'YYYY-MM-DD') as instalado
    from ordens o where o.cliente_id = ${clienteId} and o.status = 'concluido' and ${contaComoLimpeza(tx)}`;
  if (real || !s?.ultima) {
    await tx`delete from equipamentos where cliente_id = ${clienteId} and automatico`;
    return;
  }
  const mudou = await tx`
    update equipamentos set instalado_em = ${s.instalado}::date, ultima_manutencao = ${s.ultima}::date,
      lembrete_enviado_em = case when ultima_manutencao is distinct from ${s.ultima}::date then null else lembrete_enviado_em end
    where cliente_id = ${clienteId} and automatico returning id`;
  if (!mudou.length) {
    await tx`insert into equipamentos (cliente_id, tipo, instalado_em, ultima_manutencao, observacao, automatico)
      values (${clienteId}, 'Ar-condicionado', ${s.instalado}::date, ${s.ultima}::date, ${OBS}, true)`;
  }
}

/** Ao concluir: marca os aparelhos do serviço; se ninguém escolheu, todos os do cliente. */
export async function registrarServicoNosAparelhos(
  tx: Tx,
  o: { id: number; cliente_id: number; tipo_servico: string; equipamento_ids: number[] | null; data: string },
) {
  const [conta] = await tx`select 1 from ordens o where o.id = ${o.id} and ${contaComoLimpeza(tx)}`;
  if (!conta) return;
  const reais = (
    await tx<{ id: number }[]>`select id from equipamentos where cliente_id = ${o.cliente_id} and ativo and not automatico`
  ).map((e) => e.id);
  const escolhidos = reais.filter((id) => o.equipamento_ids?.includes(id));
  if (reais.length) await marcar(tx, escolhidos.length ? escolhidos : reais, o.tipo_servico, o.data);
  await acertarAutomatico(tx, o.cliente_id);
}

/** Uma vez só: quem já foi atendido antes desta regra entra nos lembretes. Não mexe em aparelho que já tem data. */
export async function incluirAtendidos(db: ReturnType<typeof postgres>) {
  await db.begin(async (tx) => {
    const [primeira] = await tx`
      insert into sis_config (chave, valor) values ('lembretes_atendidos_2', '1') on conflict do nothing returning chave`;
    if (!primeira) return;
    const feitos = await tx<{ cliente_id: number; tipo: string; dia: string }[]>`
      select o.cliente_id, o.tipo_servico as tipo, to_char(${diaDoServico(tx)}, 'YYYY-MM-DD') as dia
      from ordens o where o.status = 'concluido' and ${contaComoLimpeza(tx)} order by 3, o.id`;
    const semData = await tx<{ id: number; cliente_id: number }[]>`
      select id, cliente_id from equipamentos where ativo and not automatico and ultima_manutencao is null and instalado_em is null`;
    for (const f of feitos) {
      const ids = semData.filter((e) => e.cliente_id === f.cliente_id).map((e) => e.id);
      if (ids.length) await marcar(tx, ids, f.tipo, f.dia);
    }
    for (const id of new Set(feitos.map((f) => f.cliente_id))) await acertarAutomatico(tx, id);
  });
}
