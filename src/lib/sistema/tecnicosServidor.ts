import "server-only";
import type postgres from "postgres";

type Tx = postgres.TransactionSql;
type Sql = ReturnType<typeof postgres>;

/** Lê os técnicos do pedido. null = o pedido não fala de técnicos. Aceita também o campo antigo (tecnico_id). */
export function lerTecnicos(b: Record<string, unknown>): number[] | null {
  const id = (x: unknown) => (Number.isInteger(Number(x)) && Number(x) > 0 ? Number(x) : null);
  const lista = Array.isArray(b.tecnico_ids) ? b.tecnico_ids : "tecnico_id" in b ? [b.tecnico_id] : null;
  if (!lista) return null;
  return [...new Set(lista.map(id).filter((x) => x !== null))].slice(0, 10);
}

/** Nomes dos técnicos da OS "o", na ordem em que foram escolhidos. */
export const nomesTecnicos = (db: Sql) => db`(
  select string_agg(tp.nome, ' e ' order by ot.posicao, ot.pessoa_id)
  from ordem_tecnicos ot join fin_pessoas tp on tp.id = ot.pessoa_id where ot.ordem_id = o.id)`;

/** Dia em que o serviço "o" conta: o informado ao concluir (o mesmo do Financeiro), não o do registro no sistema. */
export const diaServico = (db: Sql) => db`coalesce((select fl.data from fin_lancamentos fl where fl.id = o.lancamento_id),
  (o.concluido_em at time zone 'America/Araguaina')::date)`;

/** A OS "o" é de algum destes técnicos? */
export const temTecnico = (db: Sql, pessoaId: number) => db`exists (
  select 1 from ordem_tecnicos ot where ot.ordem_id = o.id and ot.pessoa_id = ${pessoaId})`;

/** Grava os técnicos da OS. Devolve quem entrou agora. Em serviço já concluído, refaz a comissão. */
export async function salvarTecnicos(tx: Tx, ordemId: number, ids: number[]): Promise<number[]> {
  const antes = await tx<{ pessoa_id: number }[]>`select pessoa_id from ordem_tecnicos where ordem_id = ${ordemId}`;
  const novos = ids.filter((id) => !antes.some((a) => a.pessoa_id === id));
  if (!novos.length && antes.length === ids.length) return [];

  await tx`delete from ordem_tecnicos where ordem_id = ${ordemId} and not (pessoa_id = any(${ids}))`;
  for (const [i, id] of ids.entries()) {
    await tx`
      insert into ordem_tecnicos (ordem_id, pessoa_id, posicao, comissao_pct)
      select ${ordemId}, p.id, ${i}, p.comissao_pct from fin_pessoas p where p.id = ${id}
      on conflict (ordem_id, pessoa_id) do update set posicao = excluded.posicao`;
  }
  const [o] = await tx<{ status: string }[]>`
    update ordens set tecnico_id = ${ids[0] ?? null}, atualizado_em = now() where id = ${ordemId} returning status`;
  if (o?.status === "concluido") await calcularComissoes(tx, ordemId);
  return novos;
}

/**
 * Comissão de cada técnico: o % dele sobre o valor cheio do serviço, mesmo com mais de um técnico (não divide).
 * pctAtual: usa a comissão cadastrada hoje em Equipe (na conclusão); sem ele, mantém a que já estava na OS.
 */
export async function calcularComissoes(tx: Tx, ordemId: number, pctAtual = false) {
  if (pctAtual) {
    await tx`update ordem_tecnicos t set comissao_pct = p.comissao_pct from fin_pessoas p
      where p.id = t.pessoa_id and t.ordem_id = ${ordemId}`;
  }
  await tx`update ordem_tecnicos t set valor_parte = o.valor_total, comissao_valor = round(o.valor_total * t.comissao_pct / 100, 2)
    from ordens o where o.id = t.ordem_id and o.id = ${ordemId}`;
  await tx`update ordens set
      comissao_pct = coalesce((select comissao_pct from ordem_tecnicos where ordem_id = ${ordemId} order by posicao, pessoa_id limit 1), 0),
      comissao_valor = (select coalesce(sum(comissao_valor), 0) from ordem_tecnicos where ordem_id = ${ordemId})
    where id = ${ordemId}`;
}

/** Aplica o % atual da pessoa a todos os serviços já concluídos dela. Devolve quantos mudaram. */
export async function refazerComissoes(tx: Tx, pessoaId: number): Promise<number> {
  const mudou = await tx<{ ordem_id: number }[]>`
    update ordem_tecnicos t set comissao_pct = p.comissao_pct, comissao_valor = round(o.valor_total * p.comissao_pct / 100, 2)
    from fin_pessoas p, ordens o
    where p.id = t.pessoa_id and o.id = t.ordem_id and o.status = 'concluido' and t.pessoa_id = ${pessoaId}
      and t.comissao_pct <> p.comissao_pct
    returning t.ordem_id`;
  if (mudou.length) {
    await tx`update ordens o set
        comissao_pct = (select x.comissao_pct from ordem_tecnicos x where x.ordem_id = o.id order by x.posicao, x.pessoa_id limit 1),
        comissao_valor = (select sum(x.comissao_valor) from ordem_tecnicos x where x.ordem_id = o.id)
      where o.id = any(${mudou.map((m) => m.ordem_id)})`;
  }
  return mudou.length;
}
