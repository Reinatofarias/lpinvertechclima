"use client";

import { MARCA } from "@/lib/sistema/marca";

import { useEffect, useState } from "react";
import { Download, Share, SquarePlus, X } from "lucide-react";

// Botão "Instalar aplicativo": instala direto no Android/Chrome
// e mostra o passo a passo no iPhone (a Apple não permite instalar por botão).

type PromptEvento = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const FECHADO_KEY = "invertech_instalar_fechado";

function detectar() {
  if (typeof window === "undefined") return { instalado: true, ios: false, appInterno: false };
  const ua = navigator.userAgent;
  const instalado =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const appInterno = /Instagram|FBAN|FBAV|WhatsApp|Line\//i.test(ua);
  return { instalado, ios, appInterno };
}

export default function InstalarApp({ variante = "faixa" }: { variante?: "faixa" | "cartao" | "login" }) {
  const [info, setInfo] = useState({ instalado: true, ios: false, appInterno: false });
  const [evento, setEvento] = useState<PromptEvento | null>(null);
  const [fechado, setFechado] = useState(true);
  const [passos, setPassos] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setInfo(detectar());
      try {
        setFechado(variante === "faixa" && localStorage.getItem(FECHADO_KEY) === "1");
      } catch {
        setFechado(false);
      }
    }, 0);
    const pegar = (e: Event) => {
      e.preventDefault();
      setEvento(e as PromptEvento);
    };
    const instalou = () => setInfo((i) => ({ ...i, instalado: true }));
    window.addEventListener("beforeinstallprompt", pegar);
    window.addEventListener("appinstalled", instalou);
    return () => {
      clearTimeout(t);
      window.removeEventListener("beforeinstallprompt", pegar);
      window.removeEventListener("appinstalled", instalou);
    };
  }, [variante]);

  if (info.instalado) {
    return variante === "cartao" ? (
      <div className="cartao p-5 text-sm text-slate-600">O aplicativo já está instalado neste aparelho.</div>
    ) : null;
  }
  if (fechado) return null;

  async function instalar() {
    if (evento) {
      await evento.prompt();
      const r = await evento.userChoice;
      if (r.outcome === "accepted") setInfo((i) => ({ ...i, instalado: true }));
      setEvento(null);
    } else {
      setPassos(true);
    }
  }

  function fechar() {
    setFechado(true);
    try {
      localStorage.setItem(FECHADO_KEY, "1");
    } catch {}
  }

  return (
    <>
      <div
        className={`flex items-center gap-3 rounded-xl border border-linha bg-white p-3 ${variante === "faixa" ? "lg:hidden" : ""}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/pwa/icone-192.png" alt="" className="h-10 w-10 shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-tinta">Instale o app no celular</p>
          <p className="text-xs text-slate-500">Abre direto da tela inicial, em tela cheia.</p>
        </div>
        <button onClick={instalar} className="btn-primario shrink-0 min-h-9 px-3">
          Instalar
        </button>
        {variante === "faixa" && (
          <button onClick={fechar} aria-label="Fechar" className="shrink-0 p-1 text-slate-400">
            <X size={18} />
          </button>
        )}
      </div>

      {passos && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setPassos(false)} />
          <div
            className="relative w-full max-w-md rounded-t-2xl bg-white p-6 sm:rounded-xl"
            style={{ paddingBottom: "calc(1.5rem + env(safe-area-inset-bottom))" }}
          >
            <button onClick={() => setPassos(false)} className="absolute right-4 top-4 p-1 text-slate-400" aria-label="Fechar">
              <X size={20} />
            </button>
            <h2 className="text-xl font-semibold text-tinta">Instalar no celular</h2>

            {info.appInterno ? (
              <p className="mt-3 text-sm text-slate-600">
                Você abriu o link por dentro de outro app (WhatsApp ou Instagram). Toque nos <b>três pontinhos</b> e
                escolha <b>Abrir no navegador</b> ({info.ios ? "Safari" : "Chrome"}). Depois toque em Instalar de novo.
              </p>
            ) : info.ios ? (
              <ol className="mt-4 space-y-4 text-[15px] text-slate-700">
                <Passo n={1}>
                  Abra este endereço no <b>Safari</b>.
                </Passo>
                <Passo n={2}>
                  Toque no botão <b>Compartilhar</b>{" "}
                  <Share size={18} className="inline -mt-1 text-marca" /> (na barra de baixo ou de cima).
                </Passo>
                <Passo n={3}>
                  Role e toque em <b>Adicionar à Tela de Início</b>{" "}
                  <SquarePlus size={18} className="inline -mt-1 text-marca" />.
                </Passo>
                <Passo n={4}>
                  Toque em <b>Adicionar</b>. O ícone do {MARCA.nomeCurto} aparece na tela inicial.
                </Passo>
              </ol>
            ) : (
              <ol className="mt-4 space-y-4 text-[15px] text-slate-700">
                <Passo n={1}>
                  Abra este endereço no <b>Chrome</b>.
                </Passo>
                <Passo n={2}>
                  Toque nos <b>três pontinhos</b> ⋮ no canto de cima.
                </Passo>
                <Passo n={3}>
                  Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>{" "}
                  <Download size={18} className="inline -mt-1 text-marca" />.
                </Passo>
                <Passo n={4}>
                  Confirme em <b>Instalar</b>.
                </Passo>
              </ol>
            )}
            <button onClick={() => setPassos(false)} className="btn-primario mt-6 w-full justify-center py-3 text-base">
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function Passo({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-marca-suave text-sm font-semibold text-marca">
        {n}
      </span>
      <span className="pt-0.5">{children}</span>
    </li>
  );
}
