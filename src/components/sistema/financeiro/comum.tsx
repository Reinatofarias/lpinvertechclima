"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import type { Categoria, Lancamento, Pessoa } from "@/lib/sistema/tipos";

export const COR_ENTRADA = "#10B981";
export const COR_SAIDA = "#EF4444";
export const COR_SALDO = "#2B7DE9";
export const PALETA = [
  "#2B7DE9", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#06B6D4",
  "#EC4899", "#84CC16", "#F97316", "#64748B", "#0C2D6B", "#14B8A6",
];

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
    <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-200/70 p-1">
      {opcoes.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
            valor === o.v ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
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
    return () => window.removeEventListener("keydown", esc);
  }, [onFechar]);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-slate-900/50" onClick={onFechar} />
      <div
        className={`relative w-full ${largura} max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4">
          <h2 className="font-outfit text-lg font-bold text-slate-900">{titulo}</h2>
          <button onClick={onFechar} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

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
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{titulo}</p>
        {icone && <span className="text-slate-400">{icone}</span>}
      </div>
      <p className="mt-2 font-outfit text-xl sm:text-2xl font-bold" style={{ color: cor ?? "#0f172a" }}>
        {valor}
      </p>
      {detalhe && <p className="mt-1 text-xs text-slate-500">{detalhe}</p>}
    </div>
  );
}

export function Vazio({ texto }: { texto: string }) {
  return <p className="py-10 text-center text-sm text-slate-400">{texto}</p>;
}

export function Carregando() {
  return (
    <div className="flex justify-center py-12">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-300 border-t-[#2B7DE9]" />
    </div>
  );
}

export function SemBanco() {
  return (
    <div className="cartao p-6 max-w-2xl">
      <h2 className="font-outfit text-lg font-bold text-slate-900">Falta ligar o banco de dados</h2>
      <p className="mt-2 text-sm text-slate-600">
        O sistema está no ar, mas ainda não tem onde guardar os lançamentos. No painel da Vercel, abra o projeto do site
        → <b>Storage</b> → <b>Create Database</b> → escolha <b>Supabase</b> ou <b>Neon</b> (Postgres) e conecte a este
        projeto. Depois faça um novo deploy. As tabelas são criadas sozinhas no primeiro acesso.
      </p>
    </div>
  );
}
