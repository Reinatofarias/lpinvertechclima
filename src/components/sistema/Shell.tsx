"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Keyboard, LogOut, Menu, Plus, Search } from "lucide-react";
import MarcaLogo from "./MarcaLogo";
import Busca from "./Busca";
import { BARRA, menuDoPerfil, secaoAtiva, type Secao } from "./navegacao";
import { SessaoContexto } from "./sessao";
import { Modal, lerQuemLancou, salvarQuemLancou } from "./financeiro/comum";

const ehMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

export default function Shell({
  usuario,
  login,
  papel,
  pessoaId,
  children,
}: {
  usuario: string;
  login: string;
  papel: "admin" | "tecnico";
  pessoaId: number | null;
  children: React.ReactNode;
}) {
  const admin = papel === "admin";
  const { grupos: GRUPOS, secoes: SECOES, acoes: ACOES_NOVO } = menuDoPerfil(admin);
  const pathname = usePathname();
  const router = useRouter();
  const [painel, setPainel] = useState<null | "novo" | "mais" | "busca" | "atalhos">(null);
  const [mac, setMac] = useState(false);
  const prefixo = useRef<{ tecla: string; ate: number } | null>(null);
  const atual = secaoAtiva(pathname);

  useEffect(() => {
    const t = setTimeout(() => setMac(ehMac()), 0);
    // "Quem lançou" já vem preenchido com a pessoa deste login
    if (pessoaId && !lerQuemLancou()) salvarQuemLancou(String(pessoaId));
    return () => clearTimeout(t);
  }, [pessoaId]);

  const ir = (href: string) => {
    setPainel(null);
    router.push(href);
  };

  // Atalhos de teclado (para quem usa no computador todo dia)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPainel((p) => (p === "busca" ? null : "busca"));
        return;
      }
      const alvo = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (alvo && (alvo.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(alvo.tagName))) return;
      if (document.querySelector("[role=dialog]")) return;
      const k = e.key.toLowerCase();
      const p = prefixo.current;
      if (p && p.ate > Date.now()) {
        prefixo.current = null;
        if (p.tecla === "g") {
          const s = SECOES.find((x) => x.tecla === k);
          if (s) {
            e.preventDefault();
            setPainel(null);
            router.push(s.href);
          }
        }
        return;
      }
      if (k === "/") {
        e.preventDefault();
        setPainel("busca");
      } else if (k === "?") {
        setPainel("atalhos");
      } else if (k === "n") {
        e.preventDefault();
        setPainel("novo");
      } else if (k === "g") {
        prefixo.current = { tecla: k, ate: Date.now() + 1200 };
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, SECOES, ACOES_NOVO]);

  // Dentro do menu Novo, a letra de cada ação abre direto (N e O = orçamento)
  useEffect(() => {
    if (painel !== "novo") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const a = ACOES_NOVO.find((x) => x.tecla === e.key.toLowerCase());
      if (a) {
        e.preventDefault();
        setPainel(null);
        router.push(a.href);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [painel, router, ACOES_NOVO]);

  async function sair() {
    await fetch("/api/auth", { method: "DELETE" });
    window.location.href = "/login";
  }

  const ativa = (s: Secao) => atual?.href === s.href;
  const tecla = mac ? "⌘" : "Ctrl";

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Menu lateral (computador) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-linha bg-white lg:flex print:hidden">
        <div className="flex h-16 items-center px-5">
          <Link href="/sistema" aria-label="Início">
            <MarcaLogo altura={42} />
          </Link>
        </div>
        <div className="space-y-2 px-3 pb-3">
          <button onClick={() => setPainel("novo")} className="btn-primario w-full">
            <Plus size={17} /> Novo
            <span className="ml-auto rounded border border-white/30 px-1 text-[11px] font-medium text-white/80">N</span>
          </button>
          <button
            onClick={() => setPainel("busca")}
            className="flex h-10 w-full items-center gap-2 rounded-lg border border-linha bg-fundo px-3 text-sm text-slate-500 hover:border-slate-300"
          >
            <Search size={15} /> Buscar
            <span className="ml-auto flex gap-0.5">
              <span className="tecla">{tecla}</span>
              <span className="tecla">K</span>
            </span>
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Seções">
          {GRUPOS.map((g) => (
            <div key={g.nome ?? "topo"} className={g.nome ? "mt-5" : "mt-1"}>
              {g.nome && <p className="mb-1 px-3 text-xs font-medium text-slate-400">{g.nome}</p>}
              {g.secoes.map((s) => (
                <Link
                  key={s.href}
                  href={s.href}
                  aria-current={ativa(s) ? "page" : undefined}
                  className={`group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    ativa(s) ? "bg-marca-suave text-marca-tinta" : "text-slate-600 hover:bg-slate-50 hover:text-tinta"
                  }`}
                >
                  {ativa(s) && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-marca" />}
                  <s.icone size={17} className={ativa(s) ? "text-marca" : "text-slate-400 group-hover:text-slate-500"} />
                  {s.nome}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-linha p-3">
          <div className="flex items-center gap-2 px-2">
            <Link href="/sistema/conta" className="min-w-0 flex-1 rounded-md hover:bg-slate-50" title="Minha conta">
              <p className="truncate text-sm font-medium text-tinta">{usuario}</p>
              <p className="truncate text-xs text-slate-500">
                @{login} · {admin ? "Administrador" : "Técnico"}
              </p>
            </Link>
            <button onClick={() => setPainel("atalhos")} title="Atalhos de teclado (?)" className="btn-fantasma min-h-9 px-2">
              <Keyboard size={17} />
            </button>
            <button onClick={sair} title="Sair" className="btn-fantasma min-h-9 px-2">
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      {/* Barra de cima (celular) */}
      <header
        className="sticky top-0 z-30 flex items-center gap-2 border-b border-linha bg-white/95 px-4 pb-2.5 backdrop-blur lg:hidden print:hidden"
        style={{ paddingTop: "calc(0.625rem + env(safe-area-inset-top))" }}
      >
        <div className="min-w-0 flex-1">
          <Link href="/sistema" aria-label="Início" className="inline-block">
            <MarcaLogo altura={30} />
          </Link>
        </div>
        <button onClick={() => setPainel("busca")} className="btn-fantasma min-h-10 px-2.5" aria-label="Buscar">
          <Search size={20} />
        </button>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-4 pb-28 sm:px-6 sm:pt-6 lg:px-10 lg:pt-8 lg:pb-12">
        <SessaoContexto.Provider value={{ nome: usuario, login, papel, pessoaId, admin }}>{children}</SessaoContexto.Provider>
      </main>

      {/* Barra de baixo (celular) */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-linha bg-white/95 backdrop-blur lg:hidden print:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Navegação principal"
      >
        <div className="grid grid-cols-5">
          <ItemBarra s={BARRA[0]} ativo={ativa(BARRA[0])} />
          <ItemBarra s={BARRA[1]} ativo={ativa(BARRA[1])} />
          <button onClick={() => setPainel("novo")} className="flex flex-col items-center justify-center gap-1 py-2" aria-label="Novo">
            <span className="flex h-10 w-12 items-center justify-center rounded-xl bg-marca text-white active:bg-marca-forte">
              <Plus size={22} />
            </span>
          </button>
          <ItemBarra s={BARRA[2]} ativo={ativa(BARRA[2])} />
          <button
            onClick={() => setPainel("mais")}
            className={`flex min-w-0 flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium ${
              atual && !BARRA.includes(atual) ? "text-marca" : "text-slate-500"
            }`}
          >
            <Menu size={22} strokeWidth={1.8} />
            Mais
          </button>
        </div>
      </nav>

      {painel === "novo" && (
        <Modal titulo="O que você quer registrar?" onFechar={() => setPainel(null)} largura="max-w-md">
          <div className="-mx-2 -my-2">
            {ACOES_NOVO.map((a) => (
              <button
                key={a.href}
                onClick={() => ir(a.href)}
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-slate-50 active:bg-slate-100"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-linha text-slate-600">
                  <a.icone size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-tinta">{a.nome}</span>
                  <span className="block truncate text-xs text-slate-500">{a.ajuda}</span>
                </span>
                <span className="hidden gap-0.5 lg:flex">
                  <span className="tecla">N</span>
                  <span className="tecla">{a.tecla.toUpperCase()}</span>
                </span>
              </button>
            ))}
          </div>
        </Modal>
      )}

      {painel === "mais" && (
        <Modal titulo="Menu" onFechar={() => setPainel(null)} largura="max-w-md">
          <div className="-mx-2 -my-2 space-y-4">
            {GRUPOS.map((g) => (
              <div key={g.nome ?? "topo"}>
                {g.nome && <p className="mb-1 px-2 text-xs font-medium text-slate-400">{g.nome}</p>}
                {g.secoes.map((s) => (
                  <button
                    key={s.href}
                    onClick={() => ir(s.href)}
                    className={`flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left ${ativa(s) ? "bg-marca-suave" : "active:bg-slate-100"}`}
                  >
                    <s.icone size={19} className={ativa(s) ? "text-marca" : "text-slate-500"} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-tinta">{s.nome}</span>
                      <span className="block truncate text-xs text-slate-500">{s.ajuda}</span>
                    </span>
                  </button>
                ))}
              </div>
            ))}
            <div className="flex items-center gap-3 border-t border-linha px-2 pt-4">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-tinta">{usuario}</p>
                <p className="truncate text-xs text-slate-500">
                  @{login} · {admin ? "Administrador" : "Técnico"}
                </p>
              </div>
              <button onClick={sair} className="btn-secundario">
                <LogOut size={16} /> Sair
              </button>
            </div>
          </div>
        </Modal>
      )}

      {painel === "busca" && <Busca onFechar={() => setPainel(null)} onIr={ir} secoes={SECOES} acoes={ACOES_NOVO} />}

      {painel === "atalhos" && (
        <Modal titulo="Atalhos de teclado" onFechar={() => setPainel(null)} largura="max-w-lg">
          <div className="grid gap-6 sm:grid-cols-2">
            <ListaAtalhos
              titulo="Geral"
              itens={[
                [[tecla, "K"], "Buscar cliente, serviço ou tela"],
                [["/"], "Buscar"],
                [["N"], "Abrir o menu Novo"],
                [["?"], "Mostrar estes atalhos"],
                [["Esc"], "Fechar janela"],
              ]}
            />
            <ListaAtalhos titulo="Ir para (G e…)" itens={SECOES.map((s) => [["G", s.tecla.toUpperCase()], s.nome])} />
            <ListaAtalhos titulo="Novo (N e…)" itens={ACOES_NOVO.map((a) => [["N", a.tecla.toUpperCase()], a.nome])} />
          </div>
        </Modal>
      )}
    </div>
  );
}

function ListaAtalhos({ titulo, itens }: { titulo: string; itens: Array<[string[], string]> }) {
  return (
    <div>
      <p className="mb-2 text-xs font-medium text-slate-400">{titulo}</p>
      <ul className="space-y-1.5">
        {itens.map(([teclas, nome]) => (
          <li key={nome} className="flex items-center justify-between gap-3 text-sm">
            <span className="text-slate-600">{nome}</span>
            <span className="flex shrink-0 gap-0.5">
              {teclas.map((t) => (
                <span key={t} className="tecla">
                  {t}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ItemBarra({ s, ativo }: { s: Secao; ativo: boolean }) {
  return (
    <Link
      href={s.href}
      aria-current={ativo ? "page" : undefined}
      className={`flex min-w-0 flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium ${ativo ? "text-marca" : "text-slate-500"}`}
    >
      <s.icone size={22} strokeWidth={ativo ? 2.2 : 1.8} />
      <span className="max-w-full truncate">{s.curto ?? s.nome}</span>
    </Link>
  );
}
