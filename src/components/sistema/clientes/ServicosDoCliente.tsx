"use client";

import Link from "next/link";
import { ChevronRight, FilePlus2, Wrench } from "lucide-react";
import type { Cliente } from "@/lib/sistema/clientes";
import { dataBR, dinheiro } from "@/lib/sistema/formato";
import { STATUS, type StatusOrdem } from "@/lib/sistema/ordens";
import type { OrdemResumo } from "./DetalheCliente";

// Serviços do cliente, com atalho para novo orçamento.
export default function ServicosDoCliente({ cliente, ordens }: { cliente: Cliente; ordens: OrdemResumo[] }) {
  return (
    <div className="cartao p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-outfit text-lg font-semibold text-slate-900">
          <Wrench size={18} className="text-[#2B7DE9]" /> Serviços
        </h2>
        <Link href={`/sistema/os/nova?cliente=${cliente.id}`} className="btn-secundario px-3 py-1.5">
          <FilePlus2 size={15} /> Novo orçamento
        </Link>
      </div>
      {ordens.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">Nenhum serviço ainda.</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100">
          {ordens.map((o) => {
            const st = STATUS[o.status as StatusOrdem] ?? STATUS.orcamento;
            const quando = o.concluido_em ?? o.agendado_para;
            return (
              <li key={o.id}>
                <Link href={`/sistema/os/${o.id}`} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-slate-800">
                      {o.tipo_servico} · {dinheiro(o.valor_total)}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {quando ? dataBR(new Date(quando).toISOString().slice(0, 10)) : "sem data"}
                      {o.tecnico_nome ? ` · ${o.tecnico_nome}` : ""}
                      {o.recibo_assinado_em ? " · ✅ recibo assinado" : ""}
                    </span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${st.cor}`}>{st.nome}</span>
                  <ChevronRight size={16} className="shrink-0 text-slate-300" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
