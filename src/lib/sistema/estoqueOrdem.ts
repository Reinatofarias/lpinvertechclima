import "server-only";
import type postgres from "postgres";
import type { ItemOrdem } from "./ordens";
import { aparelhosDaOrdem, materiaisDoKit, necessidadeDeEstoque, type MaterialOrdem, type MomentoBaixa } from "./materiais";

// ============================================
// Baixa automática do estoque pela OS.
// Uma regra só: dado o status da OS e o momento configurado, o estoque "deve" ou "não deve" ter saído.
// sincronizarEstoque acerta a diferença dentro da transação, com a OS travada (for update):
//  - deve sair e ainda não saiu → baixa tudo (peças cobradas + materiais)
//  - não deve e já saiu (cancelou, voltou a orçamento) → estorna
//  - já saiu e os materiais mudaram → estorna e baixa de novo
// A coluna estoque_baixado_em é a trava contra baixa em dobro.
// ============================================

type Tx = postgres.TransactionSql;
type Sql = ReturnType<typeof postgres> | Tx;

const APROVADOS = ["aprovado", "agendado", "em_andamento", "concluido"];

export async function momentoBaixa(db: Sql): Promise<MomentoBaixa> {
  const [r] = await db<{ valor: string }[]>`select valor from sis_config where chave = 'estoque_baixa_em'`;
  return r?.valor === "conclusao" ? "conclusao" : "aprovacao";
}

const deveTerSaido = (status: string, momento: MomentoBaixa) =>
  momento === "conclusao" ? status === "concluido" : APROVADOS.includes(status);

/** Kit padrão do tipo de serviço, já multiplicado pelos aparelhos (para OS criadas sem tela, ex.: visita do contrato). */
export async function materiaisDoKitPadrao(db: Sql, tipo: string, o: Parameters<typeof aparelhosDaOrdem>[0]): Promise<MaterialOrdem[]> {
  const itens = await db<{ item_id: number; qtd: number; por_aparelho: boolean }[]>`
    select ki.item_id, ki.qtd::float8 as qtd, ki.por_aparelho
    from estoque_kits k join estoque_kit_itens ki on ki.kit_id = k.id join estoque_itens i on i.id = ki.item_id and i.ativo
    where k.id = (select id from estoque_kits where padrao and tipo_servico = ${tipo} order by id limit 1)`;
  return materiaisDoKit({ itens }, aparelhosDaOrdem(o));
}

async function estornar(tx: Tx, id: number) {
  await tx`update estoque_itens i set quantidade = i.quantidade + m.qtd
    from (select item_id, sum(quantidade) as qtd from estoque_mov where ordem_id = ${id} and tipo = 'saida' group by item_id) m
    where m.item_id = i.id`;
  await tx`delete from estoque_mov where ordem_id = ${id} and tipo = 'saida'`;
  await tx`update ordens set estoque_baixado_em = null, custo_material = 0 where id = ${id}`;
}

async function baixar(tx: Tx, id: number, lista: MaterialOrdem[], data: string | null, quem: number | null): Promise<string[]> {
  const avisos: string[] = [];
  let custo = 0;
  // ordem fixa por id: duas OS baixando os mesmos itens não travam uma à outra
  for (const m of [...lista].sort((a, b) => a.estoque_item_id - b.estoque_item_id)) {
    const [it] = await tx<{ nome: string; unidade: string; quantidade: number; custo_unit: number }[]>`
      select nome, unidade, quantidade::float8 as quantidade, custo_unit::float8 as custo_unit
      from estoque_itens where id = ${m.estoque_item_id} for update`;
    if (!it) continue; // item apagado do estoque
    if (it.quantidade < m.qtd) {
      const q = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
      avisos.push(`${it.nome}: tinha ${q(it.quantidade)} ${it.unidade}, saíram ${q(m.qtd)} (ficou ${q(it.quantidade - m.qtd)})`);
    }
    custo += m.qtd * it.custo_unit;
    await tx`update estoque_itens set quantidade = quantidade - ${m.qtd} where id = ${m.estoque_item_id}`;
    await tx`insert into estoque_mov (item_id, tipo, quantidade, custo_unit, ordem_id, data, lancado_por_id, observacao)
      values (${m.estoque_item_id}, 'saida', ${m.qtd}, ${it.custo_unit || null}, ${id},
        ${data ? tx`${data}::date` : tx`(now() at time zone 'America/Fortaleza')::date`}, ${quem}, ${`Saída automática - OS #${id}`})`;
  }
  await tx`update ordens set estoque_baixado_em = now(), custo_material = ${Math.round(custo * 100) / 100} where id = ${id}`;
  return avisos;
}

/**
 * Acerta o estoque com a situação da OS. Chamar dentro de transação, depois de mudar status, itens ou materiais.
 * Devolve avisos de estoque insuficiente (não trava: o saldo fica negativo e aparece em vermelho no Estoque).
 */
export async function sincronizarEstoque(
  tx: Tx,
  id: number,
  opc: { data?: string | null; quem?: number | null } = {},
): Promise<string[]> {
  const [o] = await tx<{ status: string; itens: ItemOrdem[]; materiais: MaterialOrdem[]; estoque_baixado_em: string | null }[]>`
    select status, itens, materiais, estoque_baixado_em from ordens where id = ${id} for update`;
  if (!o) return [];
  const deve = deveTerSaido(o.status, await momentoBaixa(tx));
  const lista = necessidadeDeEstoque(o.itens, o.materiais);

  if (!o.estoque_baixado_em) return deve ? baixar(tx, id, lista, opc.data ?? null, opc.quem ?? null) : [];
  if (!deve) {
    await estornar(tx, id);
    return [];
  }
  // já saiu: só refaz se o que saiu é diferente do que a OS pede agora
  const saiu = await tx<{ item_id: number; qtd: number }[]>`
    select item_id, sum(quantidade)::float8 as qtd from estoque_mov where ordem_id = ${id} and tipo = 'saida' group by item_id`;
  const igual =
    saiu.length === lista.length &&
    lista.every((m) => saiu.some((s) => s.item_id === m.estoque_item_id && Math.abs(s.qtd - m.qtd) < 0.0005));
  if (igual) return [];
  await estornar(tx, id);
  return baixar(tx, id, lista, opc.data ?? null, opc.quem ?? null);
}
