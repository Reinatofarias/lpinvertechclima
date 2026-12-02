"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownCircle, ArrowUpCircle, ChevronRight, FileText, MessageCircle, PiggyBank, UserPlus, Users, Wallet } from "lucide-react";
import { dinheiro } from "@/lib/sistema/formato";
import { linkWhatsapp } from "@/lib/sistema/clientes";
import { Carregando, ErroApi, SemBanco, api } from "./financeiro/comum";
import InstalarApp from "./InstalarApp";
import Notificacoes from "./Notificacoes";
import BlocosExtrasInicio from "./InicioExtras";
import { SECOES } from "./navegacao";

interface Painel {
  financeiro: { entradas: number; saidas: number; a_pagar: number; a_receber: number };
  caixinhas: number;
  clientes: { clientes: number; leads: number; leads_semana: number };
  leads: Array<{ id: number; nome: string; telefone: string | null; origem: string | null; criado_em: string }>;
}

function saudacao() {
  const h = new Date().getHours();
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

export default function Inicio() {
  const [p, setP] = useState<Painel | null>(null);
  const [erro, setErro] = useState<ErroApi | null>(null);

  useEffect(() => {
    api<Painel>("/api/sis/painel")
      .then(setP)
      .catch((e) => setErro(e instanceof ErroApi ? e : new ErroApi("Erro inesperado.", 500)));
  }, []);

  const d = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const hoje = d.charAt(0).toUpperCase() + d.slice(1);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-slate-500">{hoje}</p>
        <h1 className="font-outfit text-2xl font-bold text-slate-900 sm:text-3xl">{saudacao()}, equipe Invertech 👋</h1>
      </div>

      <InstalarApp />
      <Notificacoes variante="faixa" />

      <div className="grid grid-cols-4 gap-2">
        {[
          { href: "/sistema/os/nova", nome: "Novo orçamento", icone: FileText, cor: "text-amber-600 bg-amber-50" },
          { href: "/sistema/financeiro?aba=lancar&tipo=despesa", nome: "Saiu dinheiro", icone: ArrowDownCircle, cor: "text-red-600 bg-red-50" },
          { href: "/sistema/financeiro?aba=lancar&tipo=receita", nome: "Entrou dinheiro", icone: ArrowUpCircle, cor: "text-emerald-600 bg-emerald-50" },
          { href: "/sistema/clientes?novo=1", nome: "Novo cliente", icone: UserPlus, cor: "text-[#2B7DE9] bg-blue-50" },
        ].map((a) => (
          <Link key={a.href} href={a.href} className="cartao flex flex-col items-center gap-2 px-1.5 py-3 text-center active:scale-[0.98]">
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${a.cor}`}>
              <a.icone size={22} />
            </span>
            <span className="text-[11px] font-semibold leading-tight text-slate-700 sm:text-sm">{a.nome}</span>
          </Link>
        ))}
      </div>

      {erro ? (
        erro.codigo === "SEM_BANCO" ? <SemBanco /> : <div className="cartao p-6 text-sm text-red-700">{erro.message}</div>
      ) : !p ? (
        <Carregando />
      ) : (
        <>
          <BlocosExtrasInicio />

          {/* Leads */}
          <div className="cartao overflow-hidden">
            <Link href="/sistema/clientes?status=lead" className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-5">
              <div>
                <h2 className="font-outfit font-semibold text-slate-900">Leads do site</h2>
                <p className="text-xs text-slate-500">
                  {p.clientes.leads_semana} nos últimos 7 dias · {p.clientes.leads} aguardando
                </p>
              </div>
              <ChevronRight size={20} className="text-slate-400" />
            </Link>
            {p.leads.length === 0 ? (
              <p className="px-5 py-6 text-center text-sm text-slate-400">Nenhum lead aguardando.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {p.leads.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                    <Link href={`/sistema/clientes/${l.id}`} className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-900">{l.nome}</p>
                      <p className="truncate text-xs text-slate-500">
                        {l.origem ?? "Site"} · {new Date(l.criado_em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </Link>
                    {l.telefone && (
                      <a
                        href={linkWhatsapp(l.telefone, `Olá, ${l.nome.split(" ")[0]}! Aqui é da Invertech Clima. `)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"
                        aria-label="WhatsApp"
                      >
                        <MessageCircle size={18} />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Financeiro do mês */}
          <Link href="/sistema/financeiro" className="cartao block p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-outfit font-semibold text-slate-900">
                <Wallet size={18} className="text-[#2B7DE9]" /> Financeiro do mês
              </h2>
              <ChevronRight size={20} className="text-slate-400" />
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
              <div>
                <p className="text-xs text-slate-500">Entradas</p>
                <p className="font-semibold text-emerald-600">{dinheiro(p.financeiro.entradas)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Saídas</p>
                <p className="font-semibold text-red-600">{dinheiro(p.financeiro.saidas)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Resultado</p>
                <p className={`font-semibold ${p.financeiro.entradas - p.financeiro.saidas >= 0 ? "text-[#2B7DE9]" : "text-red-600"}`}>
                  {dinheiro(p.financeiro.entradas - p.financeiro.saidas)}
                </p>
              </div>
            </div>
            {(p.financeiro.a_pagar > 0 || p.financeiro.a_receber > 0) && (
              <p className="mt-2 text-xs text-amber-700">
                Pendente no mês: {dinheiro(p.financeiro.a_pagar)} a pagar · {dinheiro(p.financeiro.a_receber)} a receber
              </p>
            )}
          </Link>

          <div className="grid grid-cols-2 gap-3">
            <Link href="/sistema/financeiro?aba=caixinhas" className="cartao p-4">
              <PiggyBank size={20} className="text-violet-600" />
              <p className="mt-2 text-xs text-slate-500">Guardado nas caixinhas</p>
              <p className="font-outfit text-lg font-bold text-slate-900">{dinheiro(p.caixinhas)}</p>
            </Link>
            <Link href="/sistema/clientes" className="cartao p-4">
              <Users size={20} className="text-[#2B7DE9]" />
              <p className="mt-2 text-xs text-slate-500">Clientes</p>
              <p className="font-outfit text-lg font-bold text-slate-900">{p.clientes.clientes}</p>
            </Link>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {SECOES.slice(5).map((x) => (
              <Link key={x.href} href={x.href} className="cartao flex flex-col items-center gap-1.5 px-1 py-3 text-center">
                <x.icone size={20} className="text-slate-500" />
                <span className="text-[11px] font-medium leading-tight text-slate-600">{x.nome.replace(" e ajustes", "").replace(" PMOC", "")}</span>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
