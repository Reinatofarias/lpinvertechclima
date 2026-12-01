"use client";

import { useState } from "react";
import { Check, Pencil, Plus } from "lucide-react";
import type { Tipo } from "@/lib/sistema/tipos";
import { api, type Cadastros } from "./comum";
import InstalarApp from "../InstalarApp";

export default function Configuracoes({ cadastros, onAlterado }: { cadastros: Cadastros; onAlterado: () => void }) {
  return (
    <div className="space-y-6">
    <div className="max-w-xl">
      <h3 className="mb-2 font-outfit font-semibold text-slate-900">Aplicativo no celular</h3>
      <InstalarApp variante="cartao" />
    </div>
    <div className="grid gap-6 lg:grid-cols-3">
      <Lista
        titulo="Pessoas"
        descricao="Quem lança e de quem são os gastos pessoais."
        entidade="pessoa"
        itens={cadastros.pessoas}
        onAlterado={onAlterado}
      />
      <Lista
        titulo="Categorias de saída"
        entidade="categoria"
        tipo="despesa"
        itens={cadastros.categorias.filter((c) => c.tipo === "despesa")}
        onAlterado={onAlterado}
      />
      <Lista
        titulo="Categorias de entrada"
        entidade="categoria"
        tipo="receita"
        itens={cadastros.categorias.filter((c) => c.tipo === "receita")}
        onAlterado={onAlterado}
      />
    </div>
    </div>
  );
}

function Lista({
  titulo,
  descricao,
  entidade,
  tipo,
  itens,
  onAlterado,
}: {
  titulo: string;
  descricao?: string;
  entidade: "pessoa" | "categoria";
  tipo?: Tipo;
  itens: Array<{ id: number; nome: string; ativo: boolean }>;
  onAlterado: () => void;
}) {
  const [novo, setNovo] = useState("");
  const [editando, setEditando] = useState<number | null>(null);
  const [nomeEdit, setNomeEdit] = useState("");
  const [erro, setErro] = useState("");

  async function chamar(method: string, body: object) {
    setErro("");
    try {
      await api("/api/fin/cadastros", { method, body: JSON.stringify({ entidade, tipo, ...body }) });
      onAlterado();
      return true;
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro.");
      return false;
    }
  }

  return (
    <div className="cartao p-5">
      <h3 className="font-outfit font-semibold text-slate-900">{titulo}</h3>
      {descricao && <p className="text-xs text-slate-500 mt-0.5">{descricao}</p>}
      <form
        className="mt-4 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (novo.trim() && (await chamar("POST", { nome: novo }))) setNovo("");
        }}
      >
        <input className="campo" placeholder="Adicionar…" value={novo} onChange={(e) => setNovo(e.target.value)} />
        <button className="btn-primario px-3" aria-label="Adicionar">
          <Plus size={16} />
        </button>
      </form>
      {erro && <p className="mt-2 text-xs text-red-600">{erro}</p>}
      <ul className="mt-3 divide-y divide-slate-100">
        {itens.map((i) => (
          <li key={i.id} className="flex items-center gap-2 py-2">
            {editando === i.id ? (
              <form
                className="flex flex-1 gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await chamar("PATCH", { id: i.id, nome: nomeEdit })) setEditando(null);
                }}
              >
                <input className="campo py-1" value={nomeEdit} onChange={(e) => setNomeEdit(e.target.value)} autoFocus />
                <button className="btn-secundario px-2 py-1" aria-label="Salvar">
                  <Check size={15} />
                </button>
              </form>
            ) : (
              <>
                <span className={`flex-1 text-sm ${i.ativo ? "text-slate-800" : "text-slate-400 line-through"}`}>{i.nome}</span>
                <button
                  onClick={() => {
                    setEditando(i.id);
                    setNomeEdit(i.nome);
                  }}
                  className="rounded p-1 text-slate-400 hover:text-slate-700"
                  title="Renomear"
                >
                  <Pencil size={14} />
                </button>
                <button
                  onClick={() => chamar("PATCH", { id: i.id, ativo: !i.ativo })}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  {i.ativo ? "Desativar" : "Reativar"}
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
