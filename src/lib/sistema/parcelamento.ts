// Compras parceladas no cartão de crédito (seguro para usar no navegador e no servidor).
// A mesma conta roda na prévia do formulário e na API, para o que a pessoa vê ser o que é gravado.

export const PARCELAS_MIN = 2;
export const PARCELAS_MAX = 24;

/** Formas de pagamento que contam como cartão de crédito (formulário completo e lançamento rápido). */
export function ehCredito(forma: string | null | undefined): boolean {
  const f = (forma ?? "").trim().toLowerCase();
  return f === "cartão de crédito" || f === "crédito" || f === "cartao de credito" || f === "credito";
}

export interface ParcelaPrevista {
  num: number; // 1..N
  total: number; // N
  valor: number; // em reais, 2 casas
  vencimento: string; // AAAA-MM-DD (vencimento da fatura em que a parcela cai)
}

const pad = (n: number) => String(n).padStart(2, "0");
const ultimoDia = (ano: number, mes0: number) => new Date(Date.UTC(ano, mes0 + 1, 0)).getUTCDate();

/** Data do dia `dia` no mês (ano, mes0 + desloc), sem passar do último dia do mês. */
function diaNoMes(ano: number, mes0: number, desloc: number, dia: number): string {
  const total = ano * 12 + mes0 + desloc;
  const a = Math.floor(total / 12);
  const m = total - a * 12;
  const d = Math.min(Math.max(dia, 1), ultimoDia(a, m));
  return `${a}-${pad(m + 1)}-${pad(d)}`;
}

/**
 * Divide o valor em N parcelas, em centavos. A diferença do arredondamento fica na 1ª parcela,
 * para a soma bater exatamente com o total (ex.: 100,00 em 3x = 33,34 + 33,33 + 33,33).
 */
export function dividirValor(total: number, n: number): number[] {
  const centavos = Math.round(total * 100);
  const base = Math.floor(centavos / n);
  const sobra = centavos - base * n;
  return Array.from({ length: n }, (_, i) => (i === 0 ? base + sobra : base) / 100);
}

/**
 * Vencimento da fatura em que cai a 1ª parcela.
 * Compra feita antes do dia de fechamento entra na fatura que fecha naquele mês; no dia do fechamento
 * ou depois, entra na fatura seguinte. A fatura vence no mesmo mês do fechamento quando o dia de
 * vencimento é depois do fechamento; senão, no mês seguinte.
 */
export function primeiraFatura(dataCompra: string, diaFechamento: number, diaVencimento: number): { ano: number; mes0: number } {
  const [a, m, d] = dataCompra.split("-").map(Number);
  const mes0 = m - 1;
  const fechamentoNoMes = Math.min(diaFechamento, ultimoDia(a, mes0));
  let desloc = d >= fechamentoNoMes ? 1 : 0; // mês em que a fatura fecha
  if (diaVencimento <= diaFechamento) desloc += 1; // vence no mês seguinte ao fechamento
  const total = a * 12 + mes0 + desloc;
  return { ano: Math.floor(total / 12), mes0: total % 12 };
}

/** Prévia completa: valor e vencimento de cada parcela. */
export function preverParcelas(
  total: number,
  n: number,
  dataCompra: string,
  diaFechamento: number,
  diaVencimento: number,
): ParcelaPrevista[] {
  const valores = dividirValor(total, n);
  const { ano, mes0 } = primeiraFatura(dataCompra, diaFechamento, diaVencimento);
  return valores.map((valor, i) => ({
    num: i + 1,
    total: n,
    valor,
    vencimento: diaNoMes(ano, mes0, i, diaVencimento),
  }));
}

export type DadosParcelamento = { parcelas: number; fechamento: number; vencimento: number };

/** Valida o pedido de parcelamento vindo do formulário. Devolve null quando é à vista. */
export function lerParcelamento(
  b: Record<string, unknown>,
  ctx: { tipo: string; forma_pagamento: string | null; valor: number },
): { ok: true; p: DadosParcelamento | null } | { ok: false; erro: string } {
  if (b.parcelado !== true && b.parcelado !== "true" && b.parcelado !== "1") return { ok: true, p: null };
  if (ctx.tipo !== "despesa" || !ehCredito(ctx.forma_pagamento))
    return { ok: false, erro: "Parcelamento só vale para saída no cartão de crédito." };
  const parcelas = Number(b.parcelas);
  if (!Number.isInteger(parcelas) || parcelas < PARCELAS_MIN || parcelas > PARCELAS_MAX)
    return { ok: false, erro: `Informe o número de parcelas (de ${PARCELAS_MIN} a ${PARCELAS_MAX}).` };
  const dia = (x: unknown) => {
    const n = Number(x);
    return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
  };
  const fechamento = dia(b.fatura_fechamento);
  const vencimento = dia(b.fatura_vencimento);
  if (!fechamento || !vencimento) return { ok: false, erro: "Informe o dia de fechamento e de vencimento da fatura." };
  if (Math.round(ctx.valor * 100) < parcelas) return { ok: false, erro: "Valor pequeno demais para esse número de parcelas." };
  return { ok: true, p: { parcelas, fechamento, vencimento } };
}

// ---------- Dias da fatura lembrados no aparelho (por dono do gasto) ----------

const CHAVE_FATURA = "invertech_fatura_cartao";

export function lerDiasFatura(dono: string): { fechamento: string; vencimento: string } {
  try {
    const todos = JSON.parse(localStorage.getItem(CHAVE_FATURA) ?? "{}");
    const v = todos[dono];
    if (v?.fechamento && v?.vencimento) return { fechamento: String(v.fechamento), vencimento: String(v.vencimento) };
  } catch {}
  return { fechamento: "3", vencimento: "10" };
}

export function salvarDiasFatura(dono: string, fechamento: string, vencimento: string) {
  try {
    const todos = JSON.parse(localStorage.getItem(CHAVE_FATURA) ?? "{}");
    todos[dono] = { fechamento, vencimento };
    localStorage.setItem(CHAVE_FATURA, JSON.stringify(todos));
  } catch {}
}
