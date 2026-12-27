"use client";

import { useSessao } from "../sessao";
import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { BTUS, INTERVALO_PADRAO, TIPOS_EQUIPAMENTO, type Equipamento } from "@/lib/sistema/clientes";
import { Chip, Modal, api } from "../financeiro/comum";

const MARCAS = ["LG", "Samsung", "Midea", "Gree", "Elgin", "Daikin", "Fujitsu", "Carrier", "Springer", "Consul", "Philco", "Agratto", "Electrolux", "TCL", "Komeco"];
const LOCAIS = ["Sala", "Quarto", "Suíte", "Quarto 2", "Escritório", "Cozinha", "Recepção", "Loja"];

export default function FormEquipamento({
  clienteId,
  equipamento,
  onFechar,
  onSalvo,
}: {
  clienteId: number;
  equipamento?: Equipamento | null;
  onFechar: () => void;
  onSalvo: () => void;
}) {
  const { admin } = useSessao();
  const [f, setF] = useState(() => ({
    tipo: equipamento?.tipo ?? "Split",
    marca: equipamento?.marca ?? "",
    modelo: equipamento?.modelo ?? "",
    btus: equipamento?.btus ? String(equipamento.btus) : "",
    local: equipamento?.local ?? "",
    numero_serie: equipamento?.numero_serie ?? "",
    instalado_em: equipamento?.instalado_em ?? "",
    ultima_manutencao: equipamento?.ultima_manutencao ?? "",
    intervalo_meses: String(equipamento?.intervalo_meses ?? INTERVALO_PADRAO),
    observacao: equipamento?.observacao ?? "",
    quantidade: "1",
  }));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((x) => ({ ...x, [k]: e.target.value }));
  const escolher = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: x[k] === v ? "" : v }));

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setSalvando(true);
    try {
      if (equipamento) await api(`/api/sis/equipamentos/${equipamento.id}`, { method: "PUT", body: JSON.stringify({ ...f, ativo: equipamento.ativo }) });
      else await api(`/api/sis/clientes/${clienteId}/equipamentos`, { method: "POST", body: JSON.stringify(f) });
      onSalvo();
    } catch (er) {
      setErro(er instanceof Error ? er.message : "Erro ao salvar.");
      setSalvando(false);
    }
  }

  async function excluir() {
    setSalvando(true);
    try {
      await api(`/api/sis/equipamentos/${equipamento!.id}`, { method: "DELETE" });
      onSalvo();
    } catch (er) {
      setErro(er instanceof Error ? er.message : "Erro ao excluir.");
      setSalvando(false);
    }
  }

  return (
    <Modal titulo={equipamento ? "Editar equipamento" : "Novo equipamento"} onFechar={onFechar}>
      <form onSubmit={salvar} className="space-y-4">
        <div>
          <span className="rotulo">Tipo</span>
          <div className="flex flex-wrap gap-2">
            {TIPOS_EQUIPAMENTO.map((t) => (
              <Chip key={t} ativo={f.tipo === t} onClick={() => setF((x) => ({ ...x, tipo: t }))}>
                {t}
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <span className="rotulo">BTUs</span>
          <div className="flex flex-wrap gap-2">
            {BTUS.map((b) => (
              <Chip key={b} ativo={f.btus === String(b)} onClick={() => escolher("btus", String(b))}>
                {(b / 1000).toLocaleString("pt-BR")}k
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <span className="rotulo">Marca</span>
          <div className="flex flex-wrap gap-2">
            {MARCAS.map((m) => (
              <Chip key={m} ativo={f.marca === m} onClick={() => escolher("marca", m)}>
                {m}
              </Chip>
            ))}
          </div>
          <input className="campo mt-2" placeholder="Outra marca" value={MARCAS.includes(f.marca) ? "" : f.marca} onChange={set("marca")} />
        </div>
        <div>
          <span className="rotulo">Onde fica</span>
          <div className="flex flex-wrap gap-2">
            {LOCAIS.map((l) => (
              <Chip key={l} ativo={f.local === l} onClick={() => escolher("local", l)}>
                {l}
              </Chip>
            ))}
          </div>
          <input className="campo mt-2" placeholder="Outro local" value={LOCAIS.includes(f.local) ? "" : f.local} onChange={set("local")} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="rotulo">Instalado em (opcional)</span>
            <input type="date" className="campo" value={f.instalado_em} onChange={set("instalado_em")} />
          </label>
          <label>
            <span className="rotulo">Última limpeza/manutenção</span>
            <input type="date" className="campo" value={f.ultima_manutencao} onChange={set("ultima_manutencao")} />
          </label>
        </div>

        <div>
          <span className="rotulo">Manutenção a cada</span>
          <div className="flex flex-wrap gap-2">
            {["3", "4", "6", "12"].map((m) => (
              <Chip key={m} ativo={f.intervalo_meses === m} onClick={() => setF((x) => ({ ...x, intervalo_meses: m }))}>
                {m} meses
              </Chip>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="rotulo">Modelo (opcional)</span>
            <input className="campo" value={f.modelo} onChange={set("modelo")} />
          </label>
          <label>
            <span className="rotulo">Nº de série (opcional)</span>
            <input className="campo" value={f.numero_serie} onChange={set("numero_serie")} />
          </label>
        </div>
        <label className="block">
          <span className="rotulo">Observação</span>
          <textarea className="campo min-h-[56px]" value={f.observacao} onChange={set("observacao")} />
        </label>

        {!equipamento && (
          <div>
            <span className="rotulo">Quantidade de aparelhos iguais</span>
            <div className="flex flex-wrap gap-2">
              {["1", "2", "3", "4", "5"].map((q) => (
                <Chip key={q} ativo={f.quantidade === q} onClick={() => setF((x) => ({ ...x, quantidade: q }))}>
                  {q}
                </Chip>
              ))}
            </div>
          </div>
        )}

        {erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-negativo">{erro}</p>}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
          {equipamento && admin ? (
            confirmar ? (
              <button type="button" onClick={excluir} className="btn-perigo">
                Confirmar exclusão
              </button>
            ) : (
              <button type="button" onClick={() => setConfirmar(true)} className="btn text-negativo hover:bg-red-50">
                <Trash2 size={15} /> Excluir
              </button>
            )
          ) : (
            <span />
          )}
          <button type="submit" disabled={salvando} className="btn-primario px-6 py-3">
            {salvando && <Loader2 size={16} className="animate-spin" />}
            {equipamento ? "Salvar" : "Adicionar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
