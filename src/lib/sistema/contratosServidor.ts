import "server-only";
import type postgres from "postgres";

type Tx = postgres.TransactionSql;

/** Antes deste mês as mensalidades eram lançadas à mão: o lançamento automático não mexe nelas para não duplicar. */
const AUTOMATICO_DESDE = "2027-01";

/**
 * Cria no Financeiro a mensalidade "a receber" de cada contrato ativo no mês (sem repetir).
 * automatico: chamado pelo agendamento diário. Pula o vencimento anterior ao início do contrato.
 */
export async function lancarMensalidades(tx: Tx, mes: string, quem: number | null, automatico = false): Promise<number> {
  if (automatico && mes < AUTOMATICO_DESDE) return 0;
  const [cat] = await tx<{ id: number }[]>`
    select id from fin_categorias where tipo = 'receita' and nome ilike 'Contratos%' order by id limit 1`;
  const pendentes = await tx<{ id: number; nome: string; cliente_id: number; cliente_nome: string; valor: number; dia: number; inicio: string }[]>`
    select k.id, k.nome, k.cliente_id, c.nome as cliente_nome, k.valor_mensal::float8 as valor, k.dia_vencimento as dia,
      to_char(k.inicio, 'YYYY-MM-DD') as inicio
    from contratos k join clientes c on c.id = k.cliente_id
    where k.ativo and k.valor_mensal > 0
      and to_char(k.inicio, 'YYYY-MM') <= ${mes}
      and (k.fim is null or to_char(k.fim, 'YYYY-MM') >= ${mes})
      and not exists (select 1 from contrato_cobrancas cb where cb.contrato_id = k.id and cb.mes = ${mes})
    for update of k`;
  let criadas = 0;
  for (const k of pendentes) {
    const venc = `${mes}-${String(k.dia).padStart(2, "0")}`;
    if (automatico && venc < k.inicio) continue;
    const [l] = await tx<{ id: number }[]>`
      insert into fin_lancamentos (tipo, descricao, valor, data, vencimento, status, centro, categoria_id,
        lancado_por_id, observacao, cliente_id)
      values ('receita', ${`Mensalidade ${mes.split("-").reverse().join("/")} · ${k.nome} · ${k.cliente_nome}`.slice(0, 200)},
        ${k.valor}, ${venc}::date, ${venc}::date, 'pendente', 'empresa', ${cat?.id ?? null}, ${quem},
        ${automatico ? "Lançado sozinho pelo contrato" : "Gerado pelo contrato"}, ${k.cliente_id})
      returning id`;
    await tx`insert into contrato_cobrancas (contrato_id, mes, lancamento_id) values (${k.id}, ${mes}, ${l.id})`;
    criadas++;
  }
  return criadas;
}
