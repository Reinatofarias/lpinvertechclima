"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, CalendarDays, ChevronRight } from "lucide-react";
import { agruparPorCliente, type LinhaLembrete } from "@/lib/sistema/lembretes";
import { hojeISO } from "@/lib/sistema/formato";
import { STATUS, type Ordem } from "@/lib/sistema/ordens";
import { api } from "./financeiro/comum";

// Blocos da tela inicial: serviços de hoje, orçamentos aprovados sem data e lembretes de manutenção.
export default function BlocosExtrasInicio() {
  const [lembrar, setLembrar] = useState<{ atrasados: number; semana: number } | null>(null);
  const [hojeOs, setHojeOs] = useState<Ordem[] | null>(null);
  const [semData, setSemData] = useState<Ordem[]>([]);

  useEffect(() => {
    api<{ linhas: LinhaLembrete[] }>("/api/sis/lembretes?dias=7")
      .then((j) => {
        const hoje = hojeISO();
        const [y, m, d] = hoje.split("-").map(Number);
        const dt = new Date(y, m - 1, d - 15);
        const quinze = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
        const pend = agruparPorCliente(j.linhas).filter((c) => !(c.avisadoEm && c.avisadoEm >= quinze));
        setLembrar({ atrasados: pend.filter((c) => c.proxima < hoje).length, semana: pend.filter((c) => c.proxima >= hoje).length });
      })
      .catch(() => {});
    const ini = new Date();
    ini.setHours(0, 0, 0, 0);
    const fim = new Date(ini);
    fim.setDate(fim.getDate() + 1);
    api<{ ordens: Ordem[] }>(`/api/sis/ordens?de=${ini.toISOString()}&ate=${fim.toISOString()}`)
      .then((j) => setHojeOs(j.ordens.filter((o) => o.status !== "cancelado")))
      .catch(() => setHojeOs([]));
    api<{ ordens: Ordem[] }>("/api/sis/ordens?status=aprovado&semData=1")
      .then((j) => setSemData(j.ordens))
      .catch(() => {});
  }, []);

  const totalLembrar = (lembrar?.atrasados ?? 0) + (lembrar?.semana ?? 0);

  return (
    <>
      {/* Serviços de hoje */}
      <div className="cartao overflow-hidden">
        <Link href="/sistema/agenda" className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-5">
          <h2 className="flex items-center gap-2 font-outfit font-semibold text-slate-900">
            <CalendarDays size={18} className="text-[#2B7DE9]" /> Serviços de hoje
          </h2>
          <ChevronRight size={20} className="text-slate-400" />
        </Link>
        {hojeOs === null ? (
          <p className="px-5 py-4 text-sm text-slate-400">Carregando…</p>
        ) : hojeOs.length === 0 ? (
          <p className="px-5 py-5 text-center text-sm text-slate-400">Nenhum serviço marcado para hoje.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {hojeOs.map((o) => (
              <li key={o.id}>
                <Link href={`/sistema/os/${o.id}`} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <span className="w-12 shrink-0 font-outfit font-bold text-slate-900">
                    {new Date(o.agendado_para!).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-slate-800">{o.cliente_nome}</span>
                    <span className="block truncate text-xs text-slate-500">
                      {o.tipo_servico}
                      {o.cliente_bairro ? ` · ${o.cliente_bairro}` : ""}
                      {o.tecnico_nome ? ` · ${o.tecnico_nome}` : ""}
                    </span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS[o.status].cor}`}>{STATUS[o.status].nome}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {semData.length > 0 && (
          <Link href="/sistema/agenda?aba=abertos" className="block border-t border-slate-100 bg-blue-50/60 px-4 py-2.5 text-sm font-medium text-[#0C2D6B] sm:px-5">
            {semData.length} serviço{semData.length > 1 ? "s" : ""} aprovado{semData.length > 1 ? "s" : ""} esperando data →
          </Link>
        )}
      </div>

      {/* Lembretes */}
      {totalLembrar > 0 && (
        <Link href="/sistema/manutencoes" className="flex items-center gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 active:scale-[0.99]">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <BellRing size={22} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-slate-900">
              {totalLembrar} cliente{totalLembrar > 1 ? "s" : ""} para lembrar de higienização
            </span>
            <span className="block text-sm text-amber-800">
              {lembrar!.atrasados > 0 && `${lembrar!.atrasados} atrasado${lembrar!.atrasados > 1 ? "s" : ""}`}
              {lembrar!.atrasados > 0 && lembrar!.semana > 0 && " · "}
              {lembrar!.semana > 0 && `${lembrar!.semana} vence${lembrar!.semana > 1 ? "m" : ""} esta semana`}
            </span>
          </span>
          <ChevronRight size={20} className="shrink-0 text-amber-700" />
        </Link>
      )}
    </>
  );
}
