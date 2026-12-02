"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, ChevronRight } from "lucide-react";
import { agruparPorCliente, type LinhaLembrete } from "@/lib/sistema/lembretes";
import { hojeISO } from "@/lib/sistema/formato";
import { api } from "./financeiro/comum";

// Blocos da tela inicial: lembretes de manutenção (e, na etapa 2, serviços de hoje).
export default function BlocosExtrasInicio() {
  const [lembrar, setLembrar] = useState<{ atrasados: number; semana: number } | null>(null);

  useEffect(() => {
    api<{ linhas: LinhaLembrete[] }>("/api/sis/lembretes?dias=7")
      .then((j) => {
        const hoje = hojeISO();
        const [y, m, d] = hoje.split("-").map(Number);
        const quinze = new Date(y, m - 1, d - 15).toISOString().slice(0, 10);
        const pend = agruparPorCliente(j.linhas).filter((c) => !(c.avisadoEm && c.avisadoEm >= quinze));
        setLembrar({ atrasados: pend.filter((c) => c.proxima < hoje).length, semana: pend.filter((c) => c.proxima >= hoje).length });
      })
      .catch(() => {});
  }, []);

  if (!lembrar || lembrar.atrasados + lembrar.semana === 0) return null;
  const total = lembrar.atrasados + lembrar.semana;
  return (
    <Link
      href="/sistema/manutencoes"
      className="flex items-center gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 active:scale-[0.99]"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
        <BellRing size={22} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-slate-900">
          {total} cliente{total > 1 ? "s" : ""} para lembrar de higienização
        </span>
        <span className="block text-sm text-amber-800">
          {lembrar.atrasados > 0 && `${lembrar.atrasados} atrasado${lembrar.atrasados > 1 ? "s" : ""}`}
          {lembrar.atrasados > 0 && lembrar.semana > 0 && " · "}
          {lembrar.semana > 0 && `${lembrar.semana} vence${lembrar.semana > 1 ? "m" : ""} esta semana`}
        </span>
      </span>
      <ChevronRight size={20} className="shrink-0 text-amber-700" />
    </Link>
  );
}
