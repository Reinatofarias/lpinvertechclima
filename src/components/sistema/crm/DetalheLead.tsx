"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, FileText, Loader2, MessageCircle, NotebookPen, Phone, UserRound } from "lucide-react";
import { ETAPAS, TIPOS_ATIVIDADE, nomeEtapa, type Etapa, type TipoAtividade } from "@/lib/sistema/crm";
import { linkWhatsapp } from "@/lib/sistema/clientes";
import { dinheiro } from "@/lib/sistema/formato";
import { MARCA } from "@/lib/sistema/marca";
import { STATUS, type StatusOrdem } from "@/lib/sistema/ordens";
import { Carregando, Modal, api } from "../financeiro/comum";
import { tempo } from "./Funil";

interface Lead {
  id: number;
  nome: string;
  telefone: string | null;
  bairro: string | null;
  endereco: string | null;
  origem: string | null;
  origem_detalhe: Record<string, string | null> | null;
  etapa: Etapa;
  motivo_perda: string | null;
  responsavel_id: number | null;
  proximo_contato: string | null;
  criado_em: string;
  observacao: string | null;
}

interface Atividade {
  id: number;
  tipo: TipoAtividade;
  texto: string | null;
  de_etapa: string | null;
  para_etapa: string | null;
  usuario: string | null;
  criado_em: string;
}

export default function DetalheLead({
  id,
  pessoas,
  onFechar,
  onMudou,
  onDesqualificar,
}: {
  id: number;
  pessoas: Array<{ id: number; nome: string }>;
  onFechar: () => void;
  onMudou: () => void;
  onDesqualificar: (l: { id: number; nome: string; etapa: Etapa } & Record<string, unknown>) => void;
}) {
  const [d, setD] = useState<{ lead: Lead; atividades: Atividade[]; ordens: Array<{ id: number; tipo_servico: string; status: StatusOrdem; valor_total: number }> } | null>(null);
  const [rodada, setRodada] = useState(0);
  const [nota, setNota] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    api<typeof d>(`/api/sis/crm/${id}`).then(setD);
  }, [id, rodada]);

  const atualizar = () => {
    setRodada((r) => r + 1);
    onMudou();
  };

  async function patch(corpo: Record<string, unknown>) {
    setErro("");
    try {
      await api(`/api/sis/crm/${id}`, { method: "PATCH", body: JSON.stringify(corpo) });
      atualizar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao salvar.");
    }
  }

  async function registrar(tipo: "whatsapp" | "ligacao" | "visita" | "nota", texto?: string) {
    setSalvando(true);
    setErro("");
    try {
      await api(`/api/sis/crm/${id}/atividade`, { method: "POST", body: JSON.stringify({ tipo, texto }) });
      if (tipo === "nota") setNota("");
      atualizar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  const l = d?.lead;
  const utm = l?.origem_detalhe ?? {};

  return (
    <Modal titulo={l ? l.nome : "Lead"} onFechar={onFechar} largura="max-w-2xl">
      {!d || !l ? (
        <Carregando />
      ) : (
        <div className="space-y-5">
          <p className="-mt-2 text-sm text-slate-500">
            {[l.telefone, l.bairro, `chegou há ${tempo(l.criado_em)}`].filter(Boolean).join(" · ")}
            <br />
            Origem: {[l.origem, utm.utm_campaign, utm.pagina].filter(Boolean).join(" · ") || "não informada"}
          </p>

          {/* Ações de contato: abrir e registrar */}
          <div className="flex flex-wrap gap-2">
            {l.telefone && (
              <a
                href={linkWhatsapp(l.telefone, `Olá, ${l.nome.split(" ")[0]}! Aqui é da ${MARCA.nome}. `)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => registrar("whatsapp")}
                className="btn-secundario"
              >
                <MessageCircle size={16} className="text-positivo" /> WhatsApp
              </a>
            )}
            {l.telefone && (
              <a href={`tel:${l.telefone.replace(/\D/g, "")}`} onClick={() => registrar("ligacao")} className="btn-secundario">
                <Phone size={16} className="text-slate-500" /> Ligar
              </a>
            )}
            <Link href={`/sistema/os/nova?cliente=${l.id}`} className="btn-secundario">
              <FileText size={16} className="text-slate-500" /> Fazer orçamento
            </Link>
            <Link href={`/sistema/clientes/${l.id}`} className="btn-fantasma">
              Ficha completa <ArrowRight size={15} />
            </Link>
          </div>

          {/* Etapa */}
          <div>
            <p className="rotulo">Etapa</p>
            <div className="flex flex-wrap gap-2">
              {ETAPAS.map((e) => (
                <button
                  key={e.id}
                  aria-pressed={l.etapa === e.id}
                  onClick={() => (e.id === "desqualificado" ? onDesqualificar({ ...l }) : patch({ etapa: e.id }))}
                  className={`chip ${l.etapa === e.id ? "chip-ativo" : ""}`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: e.cor }} aria-hidden />
                  {e.nome}
                </button>
              ))}
            </div>
            {l.etapa === "desqualificado" && l.motivo_perda && <p className="mt-2 text-sm text-negativo">Motivo: {l.motivo_perda}</p>}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="rotulo">Responsável</span>
              <select className="campo" value={l.responsavel_id ?? ""} onChange={(e) => patch({ responsavel_id: e.target.value || null })}>
                <option value="">Sem responsável</option>
                {pessoas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="rotulo">Retornar em</span>
              <input
                type="date"
                className="campo"
                value={l.proximo_contato?.slice(0, 10) ?? ""}
                onChange={(e) => patch({ proximo_contato: e.target.value || null })}
              />
            </label>
          </div>

          {d.ordens.length > 0 && (
            <div>
              <p className="rotulo">Orçamentos e serviços</p>
              <ul className="rounded-lg border border-linha">
                {d.ordens.map((o) => (
                  <li key={o.id} className="border-b border-linha last:border-0">
                    <Link href={`/sistema/os/${o.id}`} className="flex items-center gap-3 px-3 py-2.5 text-sm hover:bg-slate-50">
                      <span className="min-w-0 flex-1 truncate text-tinta">{o.tipo_servico}</span>
                      <span className="valor text-slate-600">{dinheiro(o.valor_total)}</span>
                      <span className={`selo ${STATUS[o.status].cor}`}>{STATUS[o.status].nome}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Anotação e histórico */}
          <div>
            <p className="rotulo">Histórico</p>
            <div className="flex gap-2">
              <input
                className="campo"
                placeholder="Anotar: o que o cliente disse, o que ficou combinado…"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && nota.trim() && registrar("nota", nota)}
              />
              <button disabled={!nota.trim() || salvando} onClick={() => registrar("nota", nota)} className="btn-secundario shrink-0">
                {salvando ? <Loader2 size={16} className="animate-spin" /> : <NotebookPen size={16} />} Anotar
              </button>
            </div>
            {erro && <p className="mt-2 text-sm text-negativo">{erro}</p>}
            <ol className="mt-4 space-y-3 border-l border-linha pl-4">
              {d.atividades.map((a) => (
                <li key={a.id} className="relative">
                  <span className="absolute top-1.5 -left-[21px] h-2 w-2 rounded-full bg-slate-300" aria-hidden />
                  <p className="text-sm text-tinta">
                    <span className="font-medium">{a.tipo === "etapa" ? `Foi para ${nomeEtapa(a.para_etapa)}` : TIPOS_ATIVIDADE[a.tipo] ?? a.tipo}</span>
                    {a.texto && a.tipo !== "etapa" ? `: ${a.texto}` : a.texto && a.tipo === "etapa" && a.texto.startsWith("Motivo") ? ` · ${a.texto}` : ""}
                  </p>
                  <p className="flex items-center gap-1 text-xs text-slate-500">
                    <UserRound size={11} /> {a.usuario ?? "Sistema"} ·{" "}
                    {new Date(a.criado_em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                  </p>
                </li>
              ))}
              {d.atividades.length === 0 && <li className="text-sm text-slate-500">Nada registrado ainda.</li>}
            </ol>
          </div>
        </div>
      )}
    </Modal>
  );
}
