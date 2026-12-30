"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import type { Categoria, Lancamento, Pessoa } from "@/lib/sistema/tipos";

// Cores dos gráficos: entradas/saídas com significado; categorias em ordem fixa (paleta validada para daltonismo).
export const COR_ENTRADA = "#12805c";
export const COR_SAIDA = "#c8402f";
export const COR_SALDO = "#3a4756";
/** Caixa de dica dos gráficos. */
export const TOOLTIP = { borderRadius: 8, border: "1px solid #e2e6eb", boxShadow: "0 8px 24px -12px rgba(15,23,42,.25)", fontSize: 13 };
export const PALETA = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647", "#94a3b8", "#0e7490", "#9a3412", "#a3b81f", "#7e22ce", "#475569", "#d4a373", "#be185d"];

export interface Cadastros {
  pessoas: Pessoa[];
  categorias: Categoria[];
}

export class ErroApi extends Error {
  codigo?: string;
  status: number;
  dados?: Record<string, unknown>;
  constructor(msg: string, status: number, codigo?: string, dados?: Record<string, unknown>) {
    super(msg);
    this.status = status;
    this.codigo = codigo;
    this.dados = dados;
  }
}

export async function api<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) {
    window.location.href = "/login";
  }
  if (!r.ok) throw new ErroApi(j.erro ?? "Erro inesperado.", r.status, j.codigo, j);
  return j as T;
}

// ---------- "Quem está lançando" fica lembrado no aparelho ----------

const QUEM_LANCOU_KEY = "invertech_quem_lancou";
export function lerQuemLancou(): string {
  try {
    return localStorage.getItem(QUEM_LANCOU_KEY) ?? "";
  } catch {
    return "";
  }
}
export function salvarQuemLancou(id: string) {
  try {
    localStorage.setItem(QUEM_LANCOU_KEY, id);
  } catch {}
}

export function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`chip ${ativo ? "chip-ativo" : ""}`}>
      {children}
    </button>
  );
}

// ---------- Filtro de "centro": todos | empresa | pessoal | p<ID> ----------

export type CentroFiltro = string;

export function paramsCentro(c: CentroFiltro): Record<string, string> {
  if (c === "empresa") return { centro: "empresa" };
  if (c === "pessoal") return { centro: "pessoal" };
  if (c.startsWith("p")) return { centro: "pessoal", pessoa: c.slice(1) };
  return {};
}

export function nomeFiltroCentro(c: CentroFiltro, pessoas: Pessoa[]): string {
  if (c === "empresa") return "Empresa";
  if (c === "pessoal") return "Pessoal (todos)";
  if (c.startsWith("p")) {
    const p = pessoas.find((x) => `p${x.id}` === c);
    return p ? `Pessoal - ${p.nome}` : "Pessoal";
  }
  return "Empresa + pessoal";
}

export function SeletorCentro({
  valor,
  onChange,
  pessoas,
  incluirPessoalTodos = false,
}: {
  valor: CentroFiltro;
  onChange: (v: CentroFiltro) => void;
  pessoas: Pessoa[];
  incluirPessoalTodos?: boolean;
}) {
  const opcoes = [
    { v: "todos", n: "Tudo" },
    { v: "empresa", n: "Empresa" },
    ...(incluirPessoalTodos ? [{ v: "pessoal", n: "Pessoal (todos)" }] : []),
    ...pessoas.filter((p) => p.ativo).map((p) => ({ v: `p${p.id}`, n: p.nome })),
  ];
  return (
    <div className="inline-flex max-w-full flex-wrap gap-0.5 rounded-lg border border-linha bg-white p-0.5">
      {opcoes.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          aria-pressed={valor === o.v}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
            valor === o.v ? "bg-marca-suave text-marca-tinta" : "text-slate-600 hover:text-tinta"
          }`}
        >
          {o.n}
        </button>
      ))}
    </div>
  );
}

// ---------- Busca de lançamentos ----------

export function useLancamentos(params: Record<string, string> | null) {
  const [dados, setDados] = useState<Lancamento[]>([]);
  const [carregada, setCarregada] = useState<string | null>(null);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [rodada, setRodada] = useState(0);
  const chave = params ? new URLSearchParams(params).toString() : null;

  useEffect(() => {
    if (chave === null) return;
    let ativo = true;
    api<{ lancamentos: Lancamento[] }>(`/api/fin/lancamentos?${chave}`)
      .then((j) => {
        if (!ativo) return;
        setDados(j.lancamentos);
        setErro(null);
      })
      .catch((e) => {
        if (ativo) setErro(e instanceof ErroApi ? e : new ErroApi("Erro inesperado.", 500));
      })
      .finally(() => {
        if (ativo) setCarregada(`${chave}#${rodada}`);
      });
    return () => {
      ativo = false;
    };
  }, [chave, rodada]);

  const recarregar = useCallback(() => setRodada((r) => r + 1), []);
  return { dados, carregando: carregada !== `${chave}#${rodada}`, erro, recarregar };
}

// ---------- Peças visuais ----------

export function Modal({
  titulo,
  onFechar,
  children,
  largura = "max-w-2xl",
}: {
  titulo: string;
  onFechar: () => void;
  children: React.ReactNode;
  largura?: string;
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", esc);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = antes;
    };
  }, [onFechar]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={titulo}>
      <div className="absolute inset-0 bg-slate-900/40" onClick={onFechar} />
      <div
        className={`relative flex max-h-[92dvh] w-full ${largura} flex-col overflow-hidden rounded-t-2xl bg-white shadow-[0_20px_60px_-15px_rgba(15,23,42,0.35)] sm:rounded-xl`}
      >
        <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-slate-300 sm:hidden" />
        <div className="flex items-center justify-between gap-3 border-b border-linha px-5 py-3.5">
          <h2 className="text-base font-semibold">{titulo}</h2>
          <button onClick={onFechar} className="-mr-2 rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Fechar">
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto p-5" style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}>
          {children}
        </div>
      </div>
    </div>
  );
}

const TOM_KPI: Record<string, string> = {
  [COR_ENTRADA]: "text-positivo",
  [COR_SAIDA]: "text-negativo",
  "#10B981": "text-positivo",
  "#EF4444": "text-negativo",
  "#B45309": "text-alerta",
};

export function Kpi({
  titulo,
  valor,
  cor,
  detalhe,
  icone,
}: {
  titulo: string;
  valor: string;
  cor?: string;
  detalhe?: string;
  icone?: React.ReactNode;
}) {
  return (
    <div className="cartao p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-slate-500">{titulo}</p>
        {icone && <span className="text-slate-400 [&_svg]:h-4 [&_svg]:w-4">{icone}</span>}
      </div>
      <p className={`valor mt-1.5 text-xl font-semibold sm:text-2xl ${(cor && TOM_KPI[cor]) || "text-tinta"}`}>{valor}</p>
      {detalhe && <p className="mt-1 text-xs text-slate-500">{detalhe}</p>}
    </div>
  );
}

export function Vazio({ texto, acao }: { texto: string; acao?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <p className="max-w-sm text-sm text-slate-500">{texto}</p>
      {acao}
    </div>
  );
}

export function Carregando() {
  return (
    <div className="flex justify-center py-12" role="status" aria-label="Carregando">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-marca" />
    </div>
  );
}

export function SemBanco() {
  return (
    <div className="cartao max-w-2xl p-6">
      <h2 className="text-base font-semibold">Banco de dados não conectado</h2>
      <p className="mt-2 text-sm text-slate-600">
        O sistema está no ar, mas ainda não tem onde guardar as informações. Na Vercel, abra o projeto, vá em{" "}
        <b>Settings → Environment Variables</b> e cadastre a <b>DATABASE_URL</b> do Postgres (Supabase ou Neon). Depois
        faça um novo deploy. As tabelas são criadas sozinhas no primeiro acesso.
      </p>
    </div>
  );
}
