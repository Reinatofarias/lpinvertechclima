"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, FileText, Loader2, Search, User } from "lucide-react";
import type { AcaoNova, Secao } from "./navegacao";
import { STATUS, type StatusOrdem } from "@/lib/sistema/ordens";
import { dinheiro } from "@/lib/sistema/formato";

// Busca geral (Ctrl/⌘ K): telas, ações, clientes e serviços. Setas + Enter para quem usa teclado.

interface Item {
  id: string;
  grupo: string;
  titulo: string;
  detalhe?: string;
  href: string;
  icone: React.ComponentType<{ size?: number; className?: string }>;
  selo?: { nome: string; cor: string };
}

const normal = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function Busca({
  onFechar,
  onIr,
  secoes: SECOES,
  acoes: ACOES_NOVO,
}: {
  onFechar: () => void;
  onIr: (href: string) => void;
  secoes: Secao[];
  acoes: AcaoNova[];
}) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [remotos, setRemotos] = useState<{ q: string; itens: Item[] }>({ q: "", itens: [] });
  const input = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLDivElement>(null);

  useEffect(() => {
    input.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onFechar]);

  // Clientes e serviços vêm do servidor (com pequena espera enquanto digita)
  useEffect(() => {
    const termo = q.trim();
    if (termo.length < 2) return;
    const t = setTimeout(() => {
      fetch(`/api/sis/busca?q=${encodeURIComponent(termo)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { clientes: [], ordens: [] }))
        .then((j: { clientes: Array<{ id: number; nome: string; telefone: string | null; bairro: string | null; status: string }>; ordens: Array<{ id: number; tipo_servico: string; status: StatusOrdem; valor_total: number; cliente: string }> }) => {
          const itens: Item[] = [
            ...j.clientes.map((c) => ({
              id: `c${c.id}`,
              grupo: "Clientes",
              titulo: c.nome,
              detalhe: [c.telefone, c.bairro, c.status === "lead" ? "lead" : c.status === "perdido" ? "perdido" : null].filter(Boolean).join(" · "),
              href: `/sistema/clientes/${c.id}`,
              icone: User,
            })),
            ...j.ordens.map((o) => ({
              id: `o${o.id}`,
              grupo: "Serviços",
              titulo: `Nº ${String(o.id).padStart(5, "0")} · ${o.tipo_servico}`,
              detalhe: `${o.cliente} · ${dinheiro(o.valor_total)}`,
              href: `/sistema/os/${o.id}`,
              icone: FileText,
              selo: STATUS[o.status],
            })),
          ];
          setRemotos({ q: termo, itens });
        })
        .catch(() => {});
    }, 180);
    return () => clearTimeout(t);
  }, [q]);

  const itens = useMemo<Item[]>(() => {
    const termo = normal(q.trim());
    const bate = (...t: Array<string | undefined>) => !termo || normal(t.filter(Boolean).join(" ")).includes(termo);
    const acoes: Item[] = ACOES_NOVO.filter((a) => bate("novo nova", a.nome, a.ajuda)).map((a) => ({
      id: `n${a.href}`,
      grupo: "Criar",
      titulo: `Novo: ${a.nome.toLowerCase()}`,
      detalhe: a.ajuda,
      href: a.href,
      icone: a.icone,
    }));
    const telas: Item[] = SECOES.filter((s) => bate(s.nome, s.ajuda, s.sinonimos)).map((s) => ({
      id: `s${s.href}`,
      grupo: "Ir para",
      titulo: s.nome,
      detalhe: s.ajuda,
      href: s.href,
      icone: s.icone,
    }));
    const deServidor = termo.length >= 2 && remotos.q === q.trim() ? remotos.itens : [];
    return [...deServidor, ...telas, ...acoes].slice(0, 30);
  }, [q, remotos, SECOES, ACOES_NOVO]);

  const carregando = q.trim().length >= 2 && remotos.q !== q.trim();
  const atual = Math.min(sel, Math.max(0, itens.length - 1));

  useEffect(() => {
    lista.current?.querySelector(`[data-i="${atual}"]`)?.scrollIntoView({ block: "nearest" });
  }, [atual]);

  function teclas(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => Math.min(s + 1, itens.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter" && itens[atual]) {
      e.preventDefault();
      onIr(itens[atual].href);
    }
  }

  let grupoAnterior = "";
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-0 sm:p-6 sm:pt-[12vh]" role="dialog" aria-modal="true" aria-label="Buscar">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onFechar} />
      <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[70vh] sm:max-w-xl sm:rounded-xl sm:shadow-[0_20px_60px_-15px_rgba(15,23,42,0.35)]">
        <div
          className="flex items-center gap-3 border-b border-linha px-4"
          style={{ paddingTop: "env(safe-area-inset-top)" }}
        >
          <Search size={18} className="shrink-0 text-slate-400" />
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0);
            }}
            onKeyDown={teclas}
            placeholder="Buscar cliente, telefone, nº do serviço ou tela"
            className="h-14 min-w-0 flex-1 bg-transparent text-base text-tinta outline-none placeholder:text-slate-400 focus-visible:outline-none"
            role="combobox"
            aria-expanded="true"
            aria-controls="busca-resultados"
          />
          {carregando && <Loader2 size={16} className="animate-spin text-slate-400" />}
          <button onClick={onFechar} className="text-sm font-medium text-slate-500 sm:hidden">
            Fechar
          </button>
          <span className="tecla hidden sm:inline-flex">Esc</span>
        </div>
        <div ref={lista} id="busca-resultados" role="listbox" className="flex-1 overflow-y-auto p-2">
          {itens.length === 0 && !carregando && (
            <p className="px-3 py-8 text-center text-sm text-slate-500">Nada encontrado para &ldquo;{q}&rdquo;.</p>
          )}
          {itens.map((it, i) => {
            const cab = it.grupo !== grupoAnterior;
            grupoAnterior = it.grupo;
            return (
              <div key={it.id}>
                {cab && <p className="px-3 pt-3 pb-1 text-xs font-medium text-slate-400">{it.grupo}</p>}
                <button
                  data-i={i}
                  role="option"
                  aria-selected={i === atual}
                  onMouseMove={() => setSel(i)}
                  onClick={() => onIr(it.href)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left ${i === atual ? "bg-marca-suave" : ""}`}
                >
                  <it.icone size={17} className={i === atual ? "shrink-0 text-marca" : "shrink-0 text-slate-400"} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-tinta">{it.titulo}</span>
                    {it.detalhe && <span className="block truncate text-xs text-slate-500">{it.detalhe}</span>}
                  </span>
                  {it.selo && <span className={`selo ${it.selo.cor}`}>{it.selo.nome}</span>}
                  {i === atual && <CornerDownLeft size={14} className="hidden shrink-0 text-slate-400 sm:block" />}
                </button>
              </div>
            );
          })}
        </div>
        <div className="hidden items-center gap-4 border-t border-linha px-4 py-2 text-xs text-slate-500 sm:flex">
          <span className="flex items-center gap-1">
            <span className="tecla">↑</span>
            <span className="tecla">↓</span> navegar
          </span>
          <span className="flex items-center gap-1">
            <span className="tecla">Enter</span> abrir
          </span>
          <span className="ml-auto">Dica: G e A abre a Agenda, N e O cria um orçamento</span>
        </div>
      </div>
    </div>
  );
}
