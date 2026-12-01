"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, Wallet, X } from "lucide-react";
import Logo from "@/components/ui/Logo";

// Seções do sistema. Por enquanto só o Financeiro; as próximas entram aqui.
const SECOES = [{ href: "/sistema/financeiro", nome: "Financeiro", icone: Wallet }];

export default function Shell({ usuario, children }: { usuario: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const [aberto, setAberto] = useState(false);

  async function sair() {
    await fetch("/api/auth", { method: "DELETE" });
    window.location.href = "/login";
  }

  const menu = (
    <nav className="flex h-full flex-col">
      <div className="px-5 pt-6 pb-8">
        <Logo isDarkBg width={170} height={47} />
        <p className="mt-2 text-[11px] uppercase tracking-[0.18em] text-white/40">Sistema interno</p>
      </div>
      <div className="flex-1 px-3 space-y-1">
        {SECOES.map((s) => {
          const ativo = pathname.startsWith(s.href);
          return (
            <Link
              key={s.href}
              href={s.href}
              onClick={() => setAberto(false)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                ativo ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white"
              }`}
            >
              <s.icone size={18} />
              {s.nome}
            </Link>
          );
        })}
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

  return (
    <div className="min-h-screen lg:pl-60">
      {/* Menu lateral (computador) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 bg-[#0A1628] lg:block print:hidden">{menu}</aside>

      {/* Barra superior (celular) */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-[#0A1628] px-4 py-3 lg:hidden print:hidden">
        <Logo isDarkBg width={130} height={36} />
        <button onClick={() => setAberto(true)} className="p-2 text-white" aria-label="Abrir menu">
          <Menu size={22} />
        </button>
      </header>
      {aberto && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setAberto(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 bg-[#0A1628]">
            <button
              onClick={() => setAberto(false)}
              className="absolute right-3 top-3 p-2 text-white/70"
              aria-label="Fechar menu"
            >
              <X size={20} />
            </button>
            {menu}
          </aside>
        </div>
      )}

      <main className="mx-auto max-w-7xl p-4 pb-32 sm:p-6 sm:pb-32 lg:p-8">{children}</main>
    </div>
  );
}
