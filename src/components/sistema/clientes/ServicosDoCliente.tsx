"use client";

import { Wrench } from "lucide-react";
import type { Cliente } from "@/lib/sistema/clientes";
import { dinheiro } from "@/lib/sistema/formato";
import type { OrdemResumo } from "./DetalheCliente";

// Histórico de serviços do cliente. Na etapa 2 ganha "Novo orçamento" e o link de cada OS.
export default function ServicosDoCliente({ ordens }: { cliente: Cliente; ordens: OrdemResumo[] }) {
  if (!ordens.length) return null;
  return (
    <div className="cartao p-5">
      <h2 className="flex items-center gap-2 font-outfit text-lg font-semibold text-slate-900">
        <Wrench size={18} className="text-[#2B7DE9]" /> Serviços
      </h2>
      <ul className="mt-2 divide-y divide-slate-100 text-sm">
        {ordens.map((o) => (
          <li key={o.id} className="flex justify-between py-2">
            <span>
              #{o.id} {o.tipo_servico}
            </span>
            <span className="font-medium">{dinheiro(o.valor_total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
