// Tipos compartilhados entre a API e as telas do financeiro.

export type Tipo = "receita" | "despesa";
export type Status = "pago" | "pendente";
export type Centro = "empresa" | "pessoal";

export interface Pessoa {
  id: number;
  nome: string;
  ativo: boolean;
}

export interface Categoria {
  id: number;
  nome: string;
  tipo: Tipo;
  ativo: boolean;
}

export interface Lancamento {
  id: number;
  tipo: Tipo;
  descricao: string;
  valor: number;
  data: string; // AAAA-MM-DD
  vencimento: string | null;
  status: Status;
  centro: Centro;
  pessoa_id: number | null;
  pessoa_nome: string | null;
  categoria_id: number | null;
  categoria_nome: string | null;
  forma_pagamento: string | null;
  lancado_por_id: number | null;
  lancado_por_nome: string | null;
  observacao: string | null;
  // Compra parcelada no cartão (vazios nos lançamentos à vista)
  parcelamento_id?: string | null;
  parcela_num?: number | null;
  parcela_total?: number | null;
  compra_valor?: number | null;
  compra_data?: string | null;
}

export type LancamentoEntrada = Omit<
  Lancamento,
  | "id"
  | "pessoa_nome"
  | "categoria_nome"
  | "lancado_por_nome"
  | "parcelamento_id"
  | "parcela_num"
  | "parcela_total"
  | "compra_valor"
  | "compra_data"
>;

export const FORMAS_PAGAMENTO = [
  "Pix",
  "Dinheiro",
  "Cartão de débito",
  "Cartão de crédito",
  "Boleto",
  "Transferência",
  "Outro",
];

/** Nome do "centro" de um lançamento: Empresa ou Pessoal – Fulano. */
export function nomeCentro(l: Pick<Lancamento, "centro" | "pessoa_nome">): string {
  if (l.centro === "empresa") return "Empresa";
  return l.pessoa_nome ? `Pessoal – ${l.pessoa_nome}` : "Pessoal";
}

export function validarEntrada(b: Record<string, unknown>): { ok: true; v: LancamentoEntrada } | { ok: false; erro: string } {
  const tipo = b.tipo === "receita" || b.tipo === "despesa" ? b.tipo : null;
  if (!tipo) return { ok: false, erro: "Escolha se é entrada ou saída." };
  const descricao = String(b.descricao ?? "").trim().slice(0, 200);
  if (!descricao) return { ok: false, erro: "Informe a descrição." };
  const valor = Math.round(Number(String(b.valor ?? "").replace(",", ".")) * 100) / 100;
  if (!Number.isFinite(valor) || valor <= 0) return { ok: false, erro: "Informe um valor maior que zero." };
  const reData = /^\d{4}-\d{2}-\d{2}$/;
  const data = String(b.data ?? "");
  if (!reData.test(data)) return { ok: false, erro: "Informe a data." };
  const vencimento = b.vencimento && reData.test(String(b.vencimento)) ? String(b.vencimento) : null;
  const status = b.status === "pendente" ? "pendente" : "pago";
  const centro = b.centro === "pessoal" ? "pessoal" : b.centro === "empresa" ? "empresa" : null;
  if (!centro) return { ok: false, erro: "Escolha se é da empresa ou pessoal." };
  const int = (x: unknown) => (x === null || x === undefined || x === "" ? null : Number.isInteger(Number(x)) ? Number(x) : null);
  const pessoa_id = centro === "pessoal" ? int(b.pessoa_id) : null;
  if (centro === "pessoal" && !pessoa_id) return { ok: false, erro: "Escolha de quem é o gasto pessoal." };
  const lancado_por_id = int(b.lancado_por_id);
  if (!lancado_por_id) return { ok: false, erro: "Escolha quem está lançando." };
  const texto = (x: unknown, max: number) => {
    const s = String(x ?? "").trim().slice(0, max);
    return s || null;
  };
  return {
    ok: true,
    v: {
      tipo,
      descricao,
      valor,
      data,
      vencimento,
      status,
      centro,
      pessoa_id,
      categoria_id: int(b.categoria_id),
      forma_pagamento: texto(b.forma_pagamento, 40),
      lancado_por_id,
      observacao: texto(b.observacao, 1000),
    },
  };
}

// ---------- Caixinhas ----------

export type TipoMov = "guardar" | "resgatar" | "rendimento";

export interface Caixinha {
  id: number;
  nome: string;
  emoji: string;
  meta: number | null;
  prazo: string | null;
  centro: Centro;
  pessoa_id: number | null;
  pessoa_nome: string | null;
  arquivada: boolean;
  saldo: number; // saldo de hoje
  saldo_ate: number; // saldo no fim do período pedido
  guardou: number; // no período
  resgatou: number; // no período
  rendeu: number; // no período
}

export interface MovCaixinha {
  id: number;
  caixinha_id: number;
  tipo: TipoMov;
  valor: number;
  data: string;
  lancado_por_id: number | null;
  lancado_por_nome: string | null;
  observacao: string | null;
}

export const EMOJIS_CAIXINHA = ["💰", "🏦", "🛟", "🚗", "🏠", "✈️", "🎓", "🛠️", "❄️", "🎁", "💍", "👶", "🏖️", "📱", "🧾", "🐷"];

export function nomeDono(c: Pick<Caixinha, "centro" | "pessoa_nome">): string {
  if (c.centro === "empresa") return "Empresa";
  return c.pessoa_nome ? `Pessoal – ${c.pessoa_nome}` : "Pessoal";
}
