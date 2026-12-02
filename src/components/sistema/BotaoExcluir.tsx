"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { api } from "./financeiro/comum";

// Botão de excluir com confirmação em dois toques.
export default function BotaoExcluir({ url, aviso, rotulo = "Excluir", onExcluido }: { url: string; aviso?: string; rotulo?: string; onExcluido: () => void }) {
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");

  async function excluir() {
    setOcupado(true);
    setErro("");
    try {
      await api(url, { method: "DELETE" });
      onExcluido();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao excluir.");
      setOcupado(false);
    }
  }

  if (!confirmar) {
    return (
      <button type="button" onClick={() => setConfirmar(true)} className="mx-auto flex items-center gap-1 text-sm text-slate-400 hover:text-red-600">
        <Trash2 size={14} /> {rotulo}
      </button>
    );
  }
  return (
    <div className="space-y-2 rounded-xl bg-red-50 p-3 text-center">
      <p className="text-sm text-red-700">{aviso ?? "Tem certeza? Não dá para desfazer."}</p>
      <div className="flex justify-center gap-2">
        <button type="button" onClick={() => setConfirmar(false)} className="btn-secundario">
          Voltar
        </button>
        <button type="button" onClick={excluir} disabled={ocupado} className="btn-perigo">
          {ocupado && <Loader2 size={16} className="animate-spin" />} Confirmar exclusão
        </button>
      </div>
      {erro && <p className="text-sm text-red-600">{erro}</p>}
    </div>
  );
}
