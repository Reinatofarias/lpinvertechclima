"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { ORIGENS, mascaraTelefone, type Cliente } from "@/lib/sistema/clientes";
import { Chip, ErroApi, Modal, api } from "../financeiro/comum";

export default function FormCliente({
  cliente,
  onFechar,
  onSalvo,
}: {
  cliente?: Cliente | null;
  onFechar: () => void;
  onSalvo: (id: number) => void;
}) {
  const [f, setF] = useState(() => ({
    nome: cliente?.nome ?? "",
    telefone: cliente?.telefone ?? "",
    tipo: cliente?.tipo ?? "pf",
    documento: cliente?.documento ?? "",
    email: cliente?.email ?? "",
    endereco: cliente?.endereco ?? "",
    bairro: cliente?.bairro ?? "",
    cidade: cliente?.cidade ?? "Palmas",
    referencia: cliente?.referencia ?? "",
    observacao: cliente?.observacao ?? "",
    origem: cliente?.origem ?? "",
    status: cliente?.status ?? "cliente",
  }));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [existente, setExistente] = useState<number | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((x) => ({ ...x, [k]: e.target.value }));

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setExistente(null);
    setSalvando(true);
    try {
      if (cliente) {
        await api(`/api/sis/clientes/${cliente.id}`, { method: "PUT", body: JSON.stringify(f) });
        onSalvo(cliente.id);
      } else {
        const r = await api<{ id: number }>("/api/sis/clientes", { method: "POST", body: JSON.stringify(f) });
        onSalvo(r.id);
      }
    } catch (er) {
      setErro(er instanceof Error ? er.message : "Erro ao salvar.");
      // o servidor devolve o id do cliente que já tem esse telefone
      if (er instanceof ErroApi && er.status === 409) setExistente(Number(er.dados?.existente) || null);
      setSalvando(false);
    }
  }

  return (
    <Modal titulo={cliente ? "Editar cliente" : "Novo cliente"} onFechar={onFechar}>
      <form onSubmit={salvar} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="rotulo">Nome</span>
            <input className="campo py-3" value={f.nome} onChange={set("nome")} required autoFocus={!cliente} />
          </label>
          <label>
            <span className="rotulo">WhatsApp / telefone</span>
            <input
              className="campo py-3"
              inputMode="tel"
              value={f.telefone}
              onChange={(e) => setF((x) => ({ ...x, telefone: mascaraTelefone(e.target.value) }))}
              placeholder="(63) 99999-9999"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Chip ativo={f.tipo === "pf"} onClick={() => setF((x) => ({ ...x, tipo: "pf" }))}>
            Pessoa física
          </Chip>
          <Chip ativo={f.tipo === "pj"} onClick={() => setF((x) => ({ ...x, tipo: "pj" }))}>
            Empresa
          </Chip>
          <span className="mx-1 h-6 w-px bg-slate-200" />
          <Chip ativo={f.status === "cliente"} onClick={() => setF((x) => ({ ...x, status: "cliente" }))}>
            Cliente
          </Chip>
          <Chip ativo={f.status === "lead"} onClick={() => setF((x) => ({ ...x, status: "lead" }))}>
            Lead (ainda não fechou)
          </Chip>
          {cliente && (
            <Chip ativo={f.status === "perdido"} onClick={() => setF((x) => ({ ...x, status: "perdido" }))}>
              Perdido
            </Chip>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <label>
            <span className="rotulo">Endereço</span>
            <input className="campo" value={f.endereco} onChange={set("endereco")} placeholder="Quadra, alameda, lote, nº" />
          </label>
          <label>
            <span className="rotulo">Bairro / quadra</span>
            <input className="campo" value={f.bairro} onChange={set("bairro")} placeholder="Ex.: 405 Sul" />
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
          <label>
            <span className="rotulo">Cidade</span>
            <input className="campo" value={f.cidade} onChange={set("cidade")} />
          </label>
          <label>
            <span className="rotulo">Ponto de referência</span>
            <input className="campo" value={f.referencia} onChange={set("referencia")} />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="rotulo">{f.tipo === "pj" ? "CNPJ" : "CPF"} (opcional)</span>
            <input className="campo" inputMode="numeric" value={f.documento} onChange={set("documento")} />
          </label>
          <label>
            <span className="rotulo">E-mail (opcional)</span>
            <input className="campo" type="email" value={f.email} onChange={set("email")} />
          </label>
        </div>

        <div>
          <span className="rotulo">Como conheceu a Invertech</span>
          <div className="flex flex-wrap gap-2">
            {ORIGENS.map((o) => (
              <Chip key={o} ativo={f.origem === o} onClick={() => setF((x) => ({ ...x, origem: x.origem === o ? "" : o }))}>
                {o}
              </Chip>
            ))}
          </div>
        </div>

        <label className="block">
          <span className="rotulo">Observação</span>
          <textarea className="campo min-h-[64px]" value={f.observacao} onChange={set("observacao")} />
        </label>

        {erro && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {erro}{" "}
            {existente && (
              <a href={`/sistema/clientes/${existente}`} className="font-semibold underline">
                Abrir esse cliente
              </a>
            )}
          </p>
        )}

        <button type="submit" disabled={salvando} className="btn-primario w-full justify-center py-3.5 text-base">
          {salvando && <Loader2 size={18} className="animate-spin" />}
          {cliente ? "Salvar" : "Cadastrar cliente"}
        </button>
      </form>
    </Modal>
  );
}
