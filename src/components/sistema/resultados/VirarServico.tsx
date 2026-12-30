"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { dataBR, dinheiro } from "@/lib/sistema/formato";
import { TIPOS_SERVICO } from "@/lib/sistema/ordens";
import { Modal, api } from "../financeiro/comum";
import { SeletorTecnicos } from "../os/Tecnicos";
import { usePessoas } from "../usePessoas";

/** Uma entrada lançada direto no Financeiro passa a contar como serviço concluído, sem duplicar o dinheiro. */
export default function VirarServico({
  entrada,
  onFechar,
  onSalvo,
}: {
  entrada: { id: number; descricao: string; data: string; valor: number };
  onFechar: () => void;
  onSalvo: () => void;
}) {
  const pessoas = usePessoas();
  const [tipo, setTipo] = useState("");
  const [cliente, setCliente] = useState("");
  const [tecnicos, setTecnicos] = useState<number[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setSalvando(true);
    try {
      await api("/api/sis/ordens/de-lancamento", {
        method: "POST",
        body: JSON.stringify({ lancamento_id: entrada.id, tipo_servico: tipo, cliente, tecnico_ids: tecnicos }),
      });
      onSalvo();
    } catch (x) {
      setErro(x instanceof Error ? x.message : "Erro ao salvar.");
      setSalvando(false);
    }
  }

  return (
    <Modal titulo="Contar como serviço" onFechar={onFechar} largura="max-w-md">
      <form onSubmit={salvar} className="space-y-4">
        <p className="text-sm">
          <span className="font-medium text-tinta">{entrada.descricao}</span>
          <span className="block text-slate-500">
            {dinheiro(entrada.valor)} · {dataBR(entrada.data)}
          </span>
        </p>
        <label className="block">
          <span className="rotulo">Tipo de serviço</span>
          <select className="campo" value={tipo} onChange={(e) => setTipo(e.target.value)} required>
            <option value="">Escolha…</option>
            {TIPOS_SERVICO.map((t) => (
              <option key={t.nome}>{t.nome}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="rotulo">Nome do cliente (opcional)</span>
          <input className="campo" maxLength={120} value={cliente} onChange={(e) => setCliente(e.target.value)} />
        </label>
        <SeletorTecnicos pessoas={pessoas} valor={tecnicos} onChange={setTecnicos} />
        <p className="text-xs text-slate-500">Usa a mesma entrada do Financeiro, na mesma data. Nada é lançado de novo.</p>
        {erro && <p className="text-sm text-negativo">{erro}</p>}
        <button disabled={salvando} className="btn-primario min-h-12 w-full">
          {salvando && <Loader2 size={16} className="animate-spin" />} Contar como serviço
        </button>
      </form>
    </Modal>
  );
}
