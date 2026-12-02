import "server-only";
import type postgres from "postgres";

// Exclusões que limpam o que o registro gerou, sempre dentro de uma transação.
type Tx = postgres.TransactionSql;

/** Exclui serviços (OS): devolve ao estoque as peças usadas e apaga a entrada/saídas geradas no Financeiro. */
export async function excluirOrdens(tx: Tx, ids: number[]) {
  if (!ids.length) return;
  const usados = await tx<{ item_id: number; qtd: number }[]>`
    select item_id, sum(quantidade)::float8 as qtd from estoque_mov
    where ordem_id in ${tx(ids)} and tipo = 'saida' group by item_id`;
  for (const u of usados) await tx`update estoque_itens set quantidade = quantidade + ${u.qtd} where id = ${u.item_id}`;
  await tx`delete from estoque_mov where ordem_id in ${tx(ids)} and tipo = 'saida'`;
  await tx`delete from fin_lancamentos where ordem_id in ${tx(ids)}`;
  await tx`delete from ordens where id in ${tx(ids)}`;
}

/** Exclui um contrato: some com as cobranças ainda pendentes; as já pagas continuam no Financeiro. */
export async function excluirContratos(tx: Tx, ids: number[]) {
  if (!ids.length) return;
  await tx`
    delete from fin_lancamentos where status = 'pendente'
      and id in (select lancamento_id from contrato_cobrancas where contrato_id in ${tx(ids)} and lancamento_id is not null)`;
  await tx`delete from contratos where id in ${tx(ids)}`;
}

/** Exclui o cliente com tudo dele: serviços, contratos, aparelhos e contatos pelo site. */
export async function excluirCliente(tx: Tx, id: number) {
  const ordens = await tx<{ id: number }[]>`select id from ordens where cliente_id = ${id}`;
  await excluirOrdens(tx, ordens.map((o) => o.id));
  const contratos = await tx<{ id: number }[]>`select id from contratos where cliente_id = ${id}`;
  await excluirContratos(tx, contratos.map((c) => c.id));
  await tx`delete from leads_site where cliente_id = ${id}`;
  await tx`delete from clientes where id = ${id}`;
}
