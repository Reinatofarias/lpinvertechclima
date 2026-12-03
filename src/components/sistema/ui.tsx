"use client";

import Link from "next/link";
import { ArrowLeft, ChevronRight, type LucideIcon } from "lucide-react";

// Peças de layout usadas em todas as telas do sistema.

/** Cabeçalho da página: título, uma linha explicando para que serve e as ações principais. */
export function Cabecalho({
  titulo,
  descricao,
  acoes,
  voltar,
}: {
  titulo: React.ReactNode;
  descricao?: React.ReactNode;
  acoes?: React.ReactNode;
  voltar?: { href: string; nome: string };
}) {
  return (
    <header className="mb-5 sm:mb-6">
      {voltar && (
        <Link href={voltar.href} className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-tinta">
          <ArrowLeft size={15} /> {voltar.nome}
        </Link>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold sm:text-2xl">{titulo}</h1>
          {descricao && <p className="mt-1 max-w-2xl text-sm text-slate-500">{descricao}</p>}
        </div>
        {acoes && <div className="flex shrink-0 flex-wrap gap-2">{acoes}</div>}
      </div>
    </header>
  );
}

/** Bloco de conteúdo com título opcional e ação à direita. */
export function Painel({
  titulo,
  descricao,
  icone: Icone,
  acao,
  children,
  className = "",
  semPadding = false,
}: {
  titulo?: React.ReactNode;
  descricao?: React.ReactNode;
  icone?: LucideIcon;
  acao?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  semPadding?: boolean;
}) {
  return (
    <section className={`cartao ${className}`}>
      {titulo && (
        <div className="painel-cab">
          <div className="min-w-0 py-3">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold">
              {Icone && <Icone size={16} className="shrink-0 text-slate-400" />}
              {titulo}
            </h2>
            {descricao && <p className="mt-0.5 text-xs text-slate-500">{descricao}</p>}
          </div>
          {acao}
        </div>
      )}
      <div className={semPadding ? "" : "p-4 sm:p-5"}>{children}</div>
    </section>
  );
}

/** Link "Ver tudo" no cabeçalho de um painel. */
export function VerTudo({ href, children = "Ver tudo" }: { href: string; children?: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex shrink-0 items-center gap-0.5 text-sm font-medium text-marca hover:underline">
      {children} <ChevronRight size={15} />
    </Link>
  );
}

/** Abas com sublinhado; rolam na horizontal no celular. */
export function Abas<T extends string>({
  abas,
  ativa,
  onChange,
}: {
  abas: Array<{ id: T; nome: string; icone?: LucideIcon; conta?: number }>;
  ativa: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="-mx-4 mb-5 overflow-x-auto border-b border-linha px-4 sm:mx-0 sm:px-0" role="tablist">
      <div className="flex gap-5">
        {abas.map((a) => {
          const on = a.id === ativa;
          return (
            <button
              key={a.id}
              role="tab"
              aria-selected={on}
              onClick={() => onChange(a.id)}
              className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 py-2.5 text-sm font-medium transition-colors ${
                on ? "border-marca text-tinta" : "border-transparent text-slate-500 hover:text-tinta"
              }`}
            >
              {a.icone && <a.icone size={15} className={on ? "text-marca" : ""} />}
              {a.nome}
              {a.conta !== undefined && a.conta > 0 && (
                <span className="rounded-full bg-slate-100 px-1.5 text-xs text-slate-600">{a.conta}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Estado vazio com orientação do que fazer. */
export function Vazio({
  icone: Icone,
  titulo,
  texto,
  acao,
}: {
  icone?: LucideIcon;
  titulo: string;
  texto?: React.ReactNode;
  acao?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      {Icone && (
        <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <Icone size={18} />
        </span>
      )}
      <p className="text-sm font-medium text-tinta">{titulo}</p>
      {texto && <p className="mt-1 max-w-sm text-sm text-slate-500">{texto}</p>}
      {acao && <div className="mt-4">{acao}</div>}
    </div>
  );
}

/** Aviso dentro da página (informação, atenção, sucesso, erro). */
export function Aviso({
  tom = "info",
  icone: Icone,
  children,
  acao,
}: {
  tom?: "info" | "alerta" | "positivo" | "negativo";
  icone?: LucideIcon;
  children: React.ReactNode;
  acao?: React.ReactNode;
}) {
  const cores = {
    info: "border-marca-borda bg-marca-suave text-marca-tinta",
    alerta: "border-amber-200 bg-amber-50 text-alerta",
    positivo: "border-emerald-200 bg-emerald-50 text-positivo",
    negativo: "border-red-200 bg-red-50 text-negativo",
  }[tom];
  return (
    <div className={`flex items-start gap-3 rounded-lg border px-3.5 py-3 text-sm ${cores}`}>
      {Icone && <Icone size={17} className="mt-0.5 shrink-0" />}
      <div className="min-w-0 flex-1">{children}</div>
      {acao && <div className="shrink-0">{acao}</div>}
    </div>
  );
}
