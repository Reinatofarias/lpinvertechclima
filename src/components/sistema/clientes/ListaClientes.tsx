"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, MessageCircle, Search, UserPlus } from "lucide-react";
import { linkWhatsapp, type Cliente } from "@/lib/sistema/clientes";
import { dataBR, dinheiro } from "@/lib/sistema/formato";
import { Carregando, ErroApi, SemBanco, Vazio, api } from "../financeiro/comum";
import FormCliente from "./FormCliente";

const FILTROS = [
  { id: "todos", nome: "Todos" },
  { id: "cliente", nome: "Clientes" },
  { id: "lead", nome: "Leads" },
  { id: "perdido", nome: "Perdidos" },
];

export default function ListaClientes({ abrirNovo, statusInicial }: { abrirNovo: boolean; statusInicial: string }) {
  const router = useRouter();
  const [status, setStatus] = useState(statusInicial);
  const [busca, setBusca] = useState("");
  const [buscaAplicada, setBuscaAplicada] = useState("");
  const [dados, setDados] = useState<Cliente[] | null>(null);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [novo, setNovo] = useState(abrirNovo);

  // busca enquanto digita (com uma pequena pausa)
  useEffect(() => {
    const t = setTimeout(() => setBuscaAplicada(busca.trim()), 300);
    return () => clearTimeout(t);
  }, [busca]);

  useEffect(() => {
    let ativo = true;
    const q = new URLSearchParams({ status, busca: buscaAplicada });
    api<{ clientes: Cliente[] }>(`/api/sis/clientes?${q}`)
      .then((j) => {
        if (!ativo) return;
        setDados(j.clientes);
        setErro(null);
      })
      .catch((e) => ativo && setErro(e instanceof ErroApi ? e : new ErroApi("Erro inesperado.", 500)));
    return () => {
      ativo = false;
    };
  }, [status, buscaAplicada]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2B7DE9]">Invertech Palmas</p>
          <h1 className="font-outfit text-2xl font-bold text-slate-900 sm:text-3xl">Clientes e leads</h1>
        </div>
        <button onClick={() => setNovo(true)} className="btn-primario">
          <UserPlus size={16} /> Novo cliente
        </button>
      </div>

      <div className="relative">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          className="campo py-3 pl-11"
          placeholder="Buscar por nome, telefone ou bairro"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>

      <div className="-mx-1 flex gap-1 overflow-x-auto px-1">
        <div className="inline-flex gap-1 rounded-xl bg-slate-200/70 p-1">
          {FILTROS.map((f) => (
            <button
              key={f.id}
              onClick={() => setStatus(f.id)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                status === f.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
              }`}
            >
              {f.nome}
            </button>
          ))}
        </div>
      </div>

      {erro ? (
        erro.codigo === "SEM_BANCO" ? <SemBanco /> : <div className="cartao p-6 text-sm text-red-700">{erro.message}</div>
      ) : !dados ? (
        <Carregando />
      ) : dados.length === 0 ? (
        <div className="cartao">
          <Vazio texto={buscaAplicada ? "Ninguém encontrado com essa busca." : "Nenhum cadastro ainda."} />
        </div>
      ) : (
        <ul className="cartao divide-y divide-slate-100 overflow-hidden">
          {dados.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
              <Link href={`/sistema/clientes/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    c.status === "lead" ? "bg-amber-50 text-amber-700" : c.status === "perdido" ? "bg-slate-100 text-slate-400" : "bg-blue-50 text-[#2B7DE9]"
                  }`}
                >
                  {c.nome
                    .split(" ")
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join("")
                    .toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-semibold text-slate-900">{c.nome}</span>
                    {c.status === "lead" && (
                      <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">Lead</span>
                    )}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {[
                      c.telefone,
                      c.bairro,
                      c.status === "lead" ? c.origem : null,
                      c.qtd_equipamentos ? `${c.qtd_equipamentos} aparelho${c.qtd_equipamentos > 1 ? "s" : ""}` : null,
                      c.ultimo_servico ? `último serviço ${dataBR(c.ultimo_servico)}` : null,
                      c.total_gasto ? dinheiro(c.total_gasto) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </Link>
              {c.telefone && (
                <a
                  href={linkWhatsapp(c.telefone, `Olá, ${c.nome.split(" ")[0]}! Aqui é da Invertech Clima. `)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"
                  aria-label="WhatsApp"
                >
                  <MessageCircle size={18} />
                </a>
              )}
              <ChevronRight size={18} className="hidden shrink-0 text-slate-300 sm:block" />
            </li>
          ))}
        </ul>
      )}

      {novo && (
        <FormCliente
          onFechar={() => setNovo(false)}
          onSalvo={(id) => {
            setNovo(false);
            router.push(`/sistema/clientes/${id}`);
          }}
        />
      )}
    </div>
  );
}
