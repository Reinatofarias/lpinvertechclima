// Formatação e datas (seguro para usar no navegador).
import type { Lancamento } from "./tipos";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const dinheiro = (n: number) => brl.format(n || 0);
export const dinheiroCurto = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e6) return `R$ ${(n / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (a >= 1e3) return `R$ ${(n / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return dinheiro(n);
};

const pad = (n: number) => String(n).padStart(2, "0");
export const isoData = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hojeISO = () => isoData(new Date());

/** "2026-12-01" → "01/12/2026" */
export const dataBR = (iso: string | null) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MESES_LONGOS = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
/** "2026-12" → "dez/26" */
export const rotuloMes = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return `${MESES[m - 1]}/${String(y).slice(2)}`;
};
export const rotuloMesLongo = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  const nome = MESES_LONGOS[m - 1];
  return `${nome[0].toUpperCase()}${nome.slice(1)} de ${y}`;
};

/** Rótulo curto para eixo de gráfico: 850, 1,2 mil, 3,4 mi. */
export const eixo = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e6) return `${(n / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (a >= 1e3) return `${(n / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return Math.round(n).toLocaleString("pt-BR");
};

/** Formata o que a pessoa digita como dinheiro: "12345" → "123,45". */
export function mascaraValor(txt: string) {
  const dig = txt.replace(/\D/g, "").replace(/^0+/, "").slice(0, 11);
  if (!dig) return "";
  const n = dig.padStart(3, "0");
  const int = n.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${int},${n.slice(-2)}`;
}
export const valorDaMascara = (s: string) => Number(s.replace(/\./g, "").replace(",", ".")) || 0;
/** número → texto da máscara (para editar) */
export const mascaraDeNumero = (n: number | null) => (n ? mascaraValor(Math.round(n * 100).toString()) : "");

export interface Periodo {
  de: string;
  ate: string;
}

export function inicioMes(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
export function fimMes(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}
export function addMeses(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth() + n, 1);
}
export const periodoMes = (d = new Date()): Periodo => ({ de: isoData(inicioMes(d)), ate: isoData(fimMes(d)) });

export type Atalho = "mes" | "mes_passado" | "3meses" | "6meses" | "ano" | "ano_passado";
export const ATALHOS: Array<{ id: Atalho; nome: string }> = [
  { id: "mes", nome: "Este mês" },
  { id: "mes_passado", nome: "Mês passado" },
  { id: "3meses", nome: "Últimos 3 meses" },
  { id: "6meses", nome: "Últimos 6 meses" },
  { id: "ano", nome: "Este ano" },
  { id: "ano_passado", nome: "Ano passado" },
];
export function periodoAtalho(a: Atalho): Periodo {
  const h = new Date();
  switch (a) {
    case "mes":
      return periodoMes(h);
    case "mes_passado":
      return periodoMes(addMeses(h, -1));
    case "3meses":
      return { de: isoData(addMeses(h, -2)), ate: isoData(fimMes(h)) };
    case "6meses":
      return { de: isoData(addMeses(h, -5)), ate: isoData(fimMes(h)) };
    case "ano":
      return { de: `${h.getFullYear()}-01-01`, ate: `${h.getFullYear()}-12-31` };
    case "ano_passado":
      return { de: `${h.getFullYear() - 1}-01-01`, ate: `${h.getFullYear() - 1}-12-31` };
  }
}

/** Lista "AAAA-MM" entre duas datas (inclusive). */
export function mesesEntre(de: string, ate: string): string[] {
  const out: string[] = [];
  let [y, m] = de.slice(0, 7).split("-").map(Number);
  const [y2, m2] = ate.slice(0, 7).split("-").map(Number);
  while (y < y2 || (y === y2 && m <= m2)) {
    out.push(`${y}-${pad(m)}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
    if (out.length > 120) break;
  }
  return out;
}

// ---------- Agregações usadas no painel, relatórios e PDF ----------

export interface Totais {
  entradas: number;
  saidas: number;
  saldo: number;
  aPagar: number;
  aReceber: number;
  qtd: number;
}

export function totais(ls: Lancamento[]): Totais {
  const t: Totais = { entradas: 0, saidas: 0, saldo: 0, aPagar: 0, aReceber: 0, qtd: ls.length };
  for (const l of ls) {
    if (l.tipo === "receita") {
      t.entradas += l.valor;
      if (l.status === "pendente") t.aReceber += l.valor;
    } else {
      t.saidas += l.valor;
      if (l.status === "pendente") t.aPagar += l.valor;
    }
  }
  t.saldo = t.entradas - t.saidas;
  return t;
}

export interface LinhaGrupo {
  nome: string;
  entradas: number;
  saidas: number;
  saldo: number;
  qtd: number;
}

export function agrupar(ls: Lancamento[], chave: (l: Lancamento) => string): LinhaGrupo[] {
  const m = new Map<string, LinhaGrupo>();
  for (const l of ls) {
    const k = chave(l);
    const g = m.get(k) ?? { nome: k, entradas: 0, saidas: 0, saldo: 0, qtd: 0 };
    if (l.tipo === "receita") g.entradas += l.valor;
    else g.saidas += l.valor;
    g.saldo = g.entradas - g.saidas;
    g.qtd++;
    m.set(k, g);
  }
  return [...m.values()];
}

export function porMes(ls: Lancamento[], de: string, ate: string): LinhaGrupo[] {
  const g = new Map(agrupar(ls, (l) => l.data.slice(0, 7)).map((x) => [x.nome, x]));
  return mesesEntre(de, ate).map(
    (ym) => g.get(ym) ?? { nome: ym, entradas: 0, saidas: 0, saldo: 0, qtd: 0 },
  );
}

const isoDia = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Um ponto por dia do mês ("2026-12"). */
export function porDia(ls: Lancamento[], mesISO: string): LinhaGrupo[] {
  const g = new Map(agrupar(ls, (l) => l.data.slice(0, 10)).map((x) => [x.nome, x]));
  const [y, m] = mesISO.split("-").map(Number);
  const dias = new Date(y, m, 0).getDate();
  return Array.from({ length: dias }, (_, i) => {
    const k = `${mesISO}-${pad(i + 1)}`;
    return g.get(k) ?? { nome: k, entradas: 0, saidas: 0, saldo: 0, qtd: 0 };
  });
}

/** Segunda-feira da semana de uma data ISO. */
function inicioSemana(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7));
  return isoDia(dt);
}

/** Um ponto por semana (segunda a domingo), as últimas `n` semanas até `ate`. */
export function porSemana(ls: Lancamento[], ate: string, n = 12): LinhaGrupo[] {
  const g = new Map(agrupar(ls, (l) => inicioSemana(l.data)).map((x) => [x.nome, x]));
  const [y, m, d] = inicioSemana(ate).split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const dt = new Date(y, m - 1, d - 7 * (n - 1 - i));
    const k = isoDia(dt);
    return g.get(k) ?? { nome: k, entradas: 0, saidas: 0, saldo: 0, qtd: 0 };
  });
}

/** Soma por categoria de um tipo, do maior para o menor. */
export function porCategoria(ls: Lancamento[], tipo: "receita" | "despesa") {
  const m = new Map<string, number>();
  for (const l of ls) {
    if (l.tipo !== tipo) continue;
    const k = l.categoria_nome ?? "Sem categoria";
    m.set(k, (m.get(k) ?? 0) + l.valor);
  }
  const total = [...m.values()].reduce((a, b) => a + b, 0);
  return [...m.entries()]
    .map(([nome, valor]) => ({ nome, valor, pct: total ? valor / total : 0 }))
    .sort((a, b) => b.valor - a.valor);
}
