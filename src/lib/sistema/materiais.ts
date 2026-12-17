// Materiais do orçamento/OS e kits de materiais (seguro no navegador).
import type { ItemOrdem } from "./ordens";

/** Material gravado na OS (o preço não entra: o cliente vê só nome e quantidade). */
export interface MaterialOrdem {
  estoque_item_id: number;
  qtd: number;
}

/** Material com os dados do item, para a equipe (saldo e custo). */
export interface MaterialVisto extends MaterialOrdem {
  nome: string;
  unidade: string;
  estoque: number;
  custo_unit: number;
}

/** O que o cliente vê. */
export interface MaterialPublico {
  nome: string;
  unidade: string;
  qtd: number;
}

export interface KitItem {
  item_id: number;
  qtd: number;
  por_aparelho: boolean;
}

export interface Kit {
  id: number;
  nome: string;
  tipo_servico: string | null;
  padrao: boolean;
  itens: KitItem[];
}

/** Em que momento o estoque sai sozinho. */
export type MomentoBaixa = "aprovacao" | "conclusao";
export const MOMENTOS_BAIXA: Record<MomentoBaixa, string> = {
  aprovacao: "Quando o orçamento é aprovado",
  conclusao: "Quando o serviço é concluído",
};

const arred = (n: number) => Math.round(n * 1000) / 1000;
const reAparelho = /split|aparelho|higieniza|manuten|instala|pmoc|cassete|piso.?teto|janela/i;

/** Quantos aparelhos a OS atende: os marcados ou, sem nenhum, a quantidade das linhas de serviço; no mínimo 1. */
export function aparelhosDaOrdem(o: { equipamento_ids?: number[] | null; itens?: Array<Pick<ItemOrdem, "descricao" | "qtd" | "estoque_item_id">> | null }) {
  if (o.equipamento_ids?.length) return o.equipamento_ids.length;
  const n = (o.itens ?? [])
    .filter((i) => !i.estoque_item_id && reAparelho.test(i.descricao) && !/metro|tubula/i.test(i.descricao))
    .reduce((a, i) => a + (Number(i.qtd) || 0), 0);
  return Math.max(1, Math.round(n));
}

/** Itens do kit já multiplicados pelos aparelhos. */
export function materiaisDoKit(kit: Pick<Kit, "itens">, aparelhos: number): MaterialOrdem[] {
  return kit.itens.map((i) => ({ estoque_item_id: i.item_id, qtd: arred(i.qtd * (i.por_aparelho ? Math.max(1, aparelhos) : 1)) }));
}

/** Soma dois conjuntos de materiais (carregar um kit por cima do que já tem). */
export function somarMateriais(a: MaterialOrdem[], b: MaterialOrdem[]): MaterialOrdem[] {
  const m = new Map<number, number>();
  for (const i of [...a, ...b]) m.set(i.estoque_item_id, arred((m.get(i.estoque_item_id) ?? 0) + i.qtd));
  return [...m].map(([estoque_item_id, qtd]) => ({ estoque_item_id, qtd }));
}

/** Confere a lista vinda do navegador: ids válidos, quantidade > 0, um item por linha (repetidos somam). */
export function limparMateriais(x: unknown): MaterialOrdem[] {
  const lista = (Array.isArray(x) ? x : []).slice(0, 80) as Array<Record<string, unknown>>;
  return somarMateriais(
    [],
    lista
      .map((i) => ({ estoque_item_id: Number(i?.estoque_item_id), qtd: arred(Number(i?.qtd)) }))
      .filter((i) => Number.isInteger(i.estoque_item_id) && i.estoque_item_id > 0 && i.qtd > 0 && i.qtd < 1_000_000),
  );
}

/** Tudo o que a OS tira do estoque: peças cobradas (itens ligados ao estoque) + materiais. */
export function necessidadeDeEstoque(itens: ItemOrdem[] | null | undefined, materiais: MaterialOrdem[] | null | undefined) {
  const pecas = (itens ?? [])
    .filter((i) => i.estoque_item_id && Number(i.qtd) > 0)
    .map((i) => ({ estoque_item_id: i.estoque_item_id!, qtd: Number(i.qtd) }));
  return somarMateriais(pecas, materiais ?? []);
}
