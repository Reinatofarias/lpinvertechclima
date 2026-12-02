"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowDownCircle, ArrowUpCircle, LogOut, Menu, PiggyBank, Plus, UserPlus, X } from "lucide-react";
import Logo from "@/components/ui/Logo";
import { SECOES, BARRA, ATALHOS_MAIS, type Secao } from "./navegacao";

export default function Shell({ usuario, children }: { usuario: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [mais, setMais] = useState(false);

  async function sair() {
    await fetch("/api/auth", { method: "DELETE" });
    window.location.href = "/login";
  }

  const ativa = (s: Secao) => (s.href === "/sistema" ? pathname === "/sistema" : pathname.startsWith(s.href));

  const menuLateral = (
    <nav className="flex h-full flex-col">
      <div className="px-5 pt-6 pb-6">
        <Logo isDarkBg width={170} height={47} />
        <p className="mt-2 text-[11px] uppercase tracking-[0.18em] text-white/40">Sistema interno</p>
      </div>
      <div className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {SECOES.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            onClick={() => setMenu(false)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
              ativa(s) ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white"
            }`}
          >
            <s.icone size={18} />
            {s.nome}
          </Link>
        ))}
      </div>
      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#2B7DE9] text-sm font-bold text-white">
            IP
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{usuario}</p>
            <p className="truncate text-xs text-white/50">@invertechpalmas</p>
          </div>
          <button onClick={sair} title="Sair" className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white">
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </nav>
  );

  const irPara = (href: string) => {
    setMais(false);
    router.push(href);
  };

  const metade = Math.ceil(BARRA.length / 2);

  return (
    <div className="min-h-screen lg:pl-60">
      {/* Menu lateral (computador) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 bg-[#0A1628] lg:block print:hidden">{menuLateral}</aside>

      {/* Barra superior (celular) */}
      <header
        className="sticky top-0 z-30 flex items-center justify-between bg-[#0A1628] px-4 pb-3 lg:hidden print:hidden"
        style={{ paddingTop: "calc(0.75rem + env(safe-area-inset-top))" }}
      >
        <Link href="/sistema">
          <Logo isDarkBg width={130} height={36} />
        </Link>
        <button onClick={() => setMenu(true)} className="p-2 text-white" aria-label="Abrir menu">
          <Menu size={22} />
        </button>
      </header>
      {menu && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMenu(false)} />
          <aside className="absolute inset-y-0 right-0 w-72 bg-[#0A1628]">
            <button onClick={() => setMenu(false)} className="absolute right-3 top-3 z-10 p-2 text-white/70" aria-label="Fechar menu">
              <X size={20} />
            </button>
            {menuLateral}
          </aside>
        </div>
      )}

      <main className="mx-auto max-w-7xl p-4 pb-32 sm:p-6 sm:pb-32 lg:p-8">{children}</main>

      {/* Barra de baixo (celular), estilo app */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden print:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid" style={{ gridTemplateColumns: `repeat(${BARRA.length + 1}, minmax(0, 1fr))` }}>
          {BARRA.slice(0, metade).map((s) => (
            <ItemBarra key={s.href} s={s} ativo={ativa(s)} />
          ))}
          <button onClick={() => setMais(true)} className="flex flex-col items-center justify-center py-1.5" aria-label="Novo">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#2B7DE9] to-[#10B981] text-white shadow-lg shadow-blue-500/30 active:scale-95">
              <Plus size={26} />
            </span>
          </button>
          {BARRA.slice(metade).map((s) => (
            <ItemBarra key={s.href} s={s} ativo={ativa(s)} />
          ))}
        </div>
      </nav>

      {/* Atalhos do + */}
      {mais && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setMais(false)} />
          <div
            className="relative w-full max-w-md rounded-t-2xl bg-white p-5 sm:rounded-2xl"
            style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-outfit text-lg font-bold text-slate-900">O que você quer fazer?</h2>
              <button onClick={() => setMais(false)} className="p-1 text-slate-400" aria-label="Fechar">
                <X size={20} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                ...ATALHOS_MAIS,
                { href: "/sistema/financeiro?aba=lancar&tipo=despesa", nome: "Saiu dinheiro", icone: ArrowDownCircle, cor: "text-red-600 bg-red-50" },
                { href: "/sistema/financeiro?aba=lancar&tipo=receita", nome: "Entrou dinheiro", icone: ArrowUpCircle, cor: "text-emerald-600 bg-emerald-50" },
                { href: "/sistema/clientes?novo=1", nome: "Novo cliente", icone: UserPlus, cor: "text-[#2B7DE9] bg-blue-50" },
                { href: "/sistema/financeiro?aba=caixinhas", nome: "Caixinhas", icone: PiggyBank, cor: "text-violet-600 bg-violet-50" },
              ].map((a) => (
                <button
                  key={a.href}
                  onClick={() => irPara(a.href)}
                  className="flex flex-col items-start gap-2 rounded-xl border border-slate-200 p-3.5 text-left active:scale-[0.98]"
                >
                  <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${a.cor}`}>
                    <a.icone size={20} />
                  </span>
                  <span className="text-sm font-semibold text-slate-800">{a.nome}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ItemBarra({ s, ativo }: { s: Secao; ativo: boolean }) {
  return (
    <Link
      href={s.href}
      className={`flex min-w-0 flex-col items-center gap-1 py-2.5 text-[10.5px] font-medium ${ativo ? "text-[#2B7DE9]" : "text-slate-500"}`}
    >
      <s.icone size={22} strokeWidth={ativo ? 2.4 : 1.8} />
      <span className="max-w-full truncate">{s.curto ?? s.nome}</span>
    </Link>
  );
}
