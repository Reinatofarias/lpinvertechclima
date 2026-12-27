"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, BellRing, Loader2, X } from "lucide-react";
import { api, lerQuemLancou } from "./financeiro/comum";

// Ativa as notificações (push) neste celular: resumo da manhã + avisos de lead, orçamento aprovado e recibo assinado.

type Estado = "carregando" | "sem-suporte" | "precisa-instalar" | "bloqueado" | "desligado" | "ligado" | "sem-servidor";
const FECHADO_KEY = "invertech_notif_fechado";

function chaveParaBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const b = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

function nomeAparelho() {
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua)) return "iPad";
  if (/Android/i.test(ua)) return "Android";
  if (/Windows/i.test(ua)) return "Computador (Windows)";
  if (/Mac/i.test(ua)) return "Mac";
  return "Navegador";
}

async function registro() {
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

async function verificar(): Promise<{ estado: Estado; endpoint?: string }> {
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const instalado =
    window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return { estado: ios && !instalado ? "precisa-instalar" : "sem-suporte" };
  }
  const cfg = await api<{ configurado: boolean }>("/api/sis/push").catch(() => ({ configurado: false }));
  if (!cfg.configurado) return { estado: "sem-servidor" };
  if (Notification.permission === "denied") return { estado: "bloqueado" };
  const reg = await registro();
  const sub = await reg.pushManager.getSubscription();
  // confirma de quem é este celular (decide quais avisos ele recebe)
  if (sub) {
    api("/api/sis/push", { method: "POST", body: JSON.stringify({ subscription: sub.toJSON(), aparelho: nomeAparelho() }) }).catch(() => {});
  }
  return sub ? { estado: "ligado", endpoint: sub.endpoint } : { estado: "desligado" };
}

export default function Notificacoes({ variante = "cartao" }: { variante?: "cartao" | "faixa" }) {
  const [estado, setEstado] = useState<Estado>("carregando");
  const [endpoint, setEndpoint] = useState<string>();
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [fechado, setFechado] = useState(variante === "faixa");

  useEffect(() => {
    let vivo = true;
    verificar()
      .then((r) => {
        if (!vivo) return;
        setEstado(r.estado);
        setEndpoint(r.endpoint);
        try {
          setFechado(variante === "faixa" && localStorage.getItem(FECHADO_KEY) === "1");
        } catch {
          setFechado(false);
        }
      })
      .catch(() => vivo && setEstado("sem-suporte"));
    return () => {
      vivo = false;
    };
  }, [variante]);

  async function ativar() {
    setOcupado(true);
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setEstado(perm === "denied" ? "bloqueado" : "desligado");
        return;
      }
      const { publicKey } = await api<{ publicKey: string }>("/api/sis/push");
      const reg = await registro();
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveParaBytes(publicKey) });
      const pessoaNome = lerQuemLancou();
      await api("/api/sis/push", {
        method: "POST",
        body: JSON.stringify({ subscription: sub.toJSON(), aparelho: `${nomeAparelho()}${pessoaNome ? ` · ${pessoaNome}` : ""}` }),
      });
      setEndpoint(sub.endpoint);
      setEstado("ligado");
      await api("/api/sis/push/teste", { method: "POST", body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
      setMsg("Pronto! Uma notificação de teste foi enviada.");
    } catch (e) {
      setMsg((e as Error).message || "Não foi possível ativar.");
    } finally {
      setOcupado(false);
    }
  }

  async function desativar() {
    setOcupado(true);
    setMsg(null);
    try {
      const reg = await registro();
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await api("/api/sis/push", { method: "DELETE", body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
        await sub.unsubscribe();
      }
      setEndpoint(undefined);
      setEstado("desligado");
    } finally {
      setOcupado(false);
    }
  }

  async function testar(resumo: boolean) {
    if (!endpoint) return;
    setOcupado(true);
    setMsg(null);
    try {
      await api("/api/sis/push/teste", { method: "POST", body: JSON.stringify({ endpoint, resumo }) });
      setMsg(resumo ? "Resumo de hoje enviado para este celular." : "Teste enviado. Deve chegar em segundos.");
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  // Faixa no Início: só aparece quando dá para ativar e ainda não está ativo
  if (variante === "faixa") {
    if (fechado || estado !== "desligado") return null;
    return (
      <div className="flex items-center gap-3 rounded-xl border border-linha bg-white p-3">
        <BellRing className="h-5 w-5 shrink-0 text-marca" />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold text-tinta">Receber avisos no celular</p>
          <p className="text-slate-600">Resumo do dia às 7h, lead novo, orçamento aprovado e recibo assinado.</p>
        </div>
        <button className="btn-primario shrink-0 min-h-9 px-3" onClick={ativar} disabled={ocupado}>
          {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : "Ativar"}
        </button>
        <button
          aria-label="Fechar"
          className="shrink-0 p-1 text-slate-400"
          onClick={() => {
            setFechado(true);
            try {
              localStorage.setItem(FECHADO_KEY, "1");
            } catch {}
          }}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="cartao space-y-3 p-4 sm:p-5">
      <h2 className="flex items-center gap-2 font-semibold text-tinta">
        <Bell className="h-4 w-4 text-slate-400" /> Notificações neste celular
      </h2>
      <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-600">
        <li>Todo dia às 7h: serviços do dia, retornos de leads, clientes para lembrar de higienização. Contas a pagar e a receber só para administradores</li>
        <li>Na hora: lead novo do site, lead há mais de 1 hora sem contato, orçamento aprovado e recibo assinado</li>
        <li>Para o técnico: serviço novo na agenda dele ou horário que mudou</li>
      </ul>

      {estado === "carregando" && <p className="text-sm text-slate-500">Verificando…</p>}
      {estado === "sem-servidor" && <p className="text-sm text-alerta">As notificações ainda estão sendo configuradas no servidor.</p>}
      {estado === "precisa-instalar" && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-alerta">
          No iPhone, primeiro instale o app na tela de início (botão abaixo) e abra por ele. Depois volte aqui e toque em Ativar.
        </p>
      )}
      {estado === "sem-suporte" && <p className="text-sm text-slate-500">Este navegador não aceita notificações. Use o Chrome no Android ou o app instalado no iPhone.</p>}
      {estado === "bloqueado" && (
        <p className="rounded-xl bg-red-50 p-3 text-sm text-negativo">
          As notificações foram bloqueadas neste celular. Libere em Ajustes → Notificações (iPhone) ou no cadeado ao lado do endereço (Android) e recarregue.
        </p>
      )}
      {estado === "desligado" && (
        <button className="btn btn-primario w-full sm:w-auto" onClick={ativar} disabled={ocupado}>
          {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />} Ativar notificações
        </button>
      )}
      {estado === "ligado" && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-positivo">Ativado neste celular</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-secundario text-sm" onClick={() => testar(false)} disabled={ocupado}>
              Enviar teste
            </button>
            <button className="btn btn-secundario text-sm" onClick={() => testar(true)} disabled={ocupado}>
              Ver resumo de hoje
            </button>
            <button className="btn btn-secundario text-sm text-slate-500" onClick={desativar} disabled={ocupado}>
              <BellOff className="h-4 w-4" /> Desativar
            </button>
          </div>
        </div>
      )}
      {msg && <p className="text-sm text-slate-600">{msg}</p>}
    </div>
  );
}
