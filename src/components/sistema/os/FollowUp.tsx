"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarClock, Eye, MessageCircle, Phone, X } from "lucide-react";
import { linkWhatsapp } from "@/lib/sistema/clientes";
import { MOTIVOS_PERDA } from "@/lib/sistema/crm";
import { PASSOS, TOTAL_PASSOS, mensagemFollowup } from "@/lib/sistema/followup";
import { dataBR } from "@/lib/sistema/formato";
import { linkPublico, type Ordem } from "@/lib/sistema/ordens";
import { Modal, api } from "../financeiro/comum";

const amanha = (mais = 1) => {
  const d = new Date();
  d.setDate(d.getDate() + mais);
  return d.toLocaleDateString("sv-SE");
};

/** Follow-up de um orçamento: em que contato está, a mensagem pronta e o que fazer com a resposta. */
export default function FollowUp({ o, onMudou, noDetalhe = false }: { o: Ordem; onMudou: () => void; noDetalhe?: boolean }) {
  const [modal, setModal] = useState<null | "adiar" | "encerrar">(null);
  const [dia, setDia] = useState(() => amanha(3));
  const [motivo, setMotivo] = useState("");
  const [outro, setOutro] = useState("");
  const [erro, setErro] = useState("");
  if (o.status !== "orcamento" || !o.followup) return null;

  const s = o.followup;
  const passo = Math.min(o.retomadas, TOTAL_PASSOS - 1);
  const naHora = s === "falar" || s === "decidir";
  const titulo =
    s === "conferir"
      ? "A data marcada passou e o orçamento não foi aprovado"
      : s === "marcado"
        ? "Tem data marcada, falta aprovar"
        : s === "fora"
          ? "Lead desqualificado, sem follow-up"
          : s === "decidir"
            ? `${TOTAL_PASSOS} contatos feitos, sem resposta`
            : o.retomadas >= TOTAL_PASSOS
              ? `${TOTAL_PASSOS} contatos feitos, esperando resposta`
              : `Contato ${passo + 1} de ${TOTAL_PASSOS}: ${PASSOS[passo].nome.toLowerCase()}`;
  const detalhe = [
    s === "falar" || s === "decidir" ? "para hoje" : s === "aguardar" && o.proximo_followup ? `falar em ${dataBR(o.proximo_followup)}` : null,
    o.retomada_em ? `último contato ${new Date(o.retomada_em).toLocaleDateString("pt-BR")}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  async function enviar(corpo: Record<string, unknown>) {
    setErro("");
    try {
      await api(`/api/sis/ordens/${o.id}`, { method: "PATCH", keepalive: true, body: JSON.stringify(corpo) });
      setModal(null);
      onMudou();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar.");
    }
  }

  const final = motivo === "Outro" ? outro.trim() : motivo;
  return (
    <div className={noDetalhe ? "rounded-lg border border-linha p-3" : "border-t border-linha px-4 py-3"}>
      <p className={`text-sm font-medium ${s === "conferir" || s === "decidir" ? "text-alerta" : "text-tinta"}`}>{titulo}</p>
      {detalhe && <p className="mt-0.5 text-xs text-slate-500">{detalhe}</p>}
      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
        <Eye size={12} className="shrink-0" />
        {o.visto_em
          ? `Cliente abriu o orçamento em ${new Date(o.visto_em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`
          : "Sem registro de que o cliente abriu"}
      </p>

      {s !== "fora" && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {s === "conferir" && !noDetalhe && (
            <Link href={`/sistema/os/${o.id}`} className="btn-secundario min-h-9">
              Conferir serviço
            </Link>
          )}
          {s !== "conferir" && s !== "marcado" && o.cliente_telefone && (
            <>
              {s !== "decidir" && (
                <a
                  href={linkWhatsapp(o.cliente_telefone, mensagemFollowup(o, typeof window === "undefined" ? "" : linkPublico(window.location.origin, o.token_publico)))}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => enviar({ acao: "retomada" })}
                  className={`${naHora ? "btn-primario" : "btn-secundario"} min-h-9`}
                >
                  <MessageCircle size={15} /> Enviar mensagem
                </a>
              )}
              <a href={`tel:${o.cliente_telefone.replace(/\D/g, "")}`} onClick={() => enviar({ acao: "retomada", canal: "ligacao" })} className="btn-secundario min-h-9">
                <Phone size={15} /> Ligar
              </a>
            </>
          )}
          {s !== "conferir" && s !== "marcado" && (
            <button onClick={() => setModal("adiar")} className="btn-secundario min-h-9">
              <CalendarClock size={15} /> Falar outro dia
            </button>
          )}
          <button onClick={() => setModal("encerrar")} className="btn-secundario min-h-9">
            <X size={15} /> Não vai fechar
          </button>
        </div>
      )}
      {erro && !modal && <p className="mt-2 text-sm text-negativo">{erro}</p>}

      {modal === "adiar" && (
        <Modal titulo="Falar outro dia" onFechar={() => setModal(null)} largura="max-w-md">
          <label className="block">
            <span className="rotulo">O cliente pediu para falar em</span>
            <input type="date" className="campo" min={amanha()} value={dia} onChange={(e) => setDia(e.target.value)} />
          </label>
          {erro && <p className="mt-2 text-sm text-negativo">{erro}</p>}
          <button disabled={!dia} onClick={() => enviar({ acao: "adiar_followup", data: dia })} className="btn-primario mt-5 w-full justify-center">
            Salvar data
          </button>
        </Modal>
      )}
      {modal === "encerrar" && (
        <Modal titulo={`${o.cliente_nome} não vai fechar`} onFechar={() => setModal(null)} largura="max-w-md">
          <p className="mb-3 text-sm text-slate-600">Qual foi o motivo? O orçamento é encerrado e o motivo entra nos números do funil.</p>
          <div className="flex flex-wrap gap-2">
            {MOTIVOS_PERDA.map((m) => (
              <button key={m} type="button" onClick={() => setMotivo(m)} className={`chip ${motivo === m ? "chip-ativo" : ""}`} aria-pressed={motivo === m}>
                {m}
              </button>
            ))}
          </div>
          {motivo === "Outro" && <input className="campo mt-3" placeholder="Escreva o motivo" value={outro} onChange={(e) => setOutro(e.target.value)} autoFocus />}
          {erro && <p className="mt-2 text-sm text-negativo">{erro}</p>}
          <button disabled={!final} onClick={() => enviar({ acao: "encerrar_followup", motivo: final })} className="btn-perigo mt-5 w-full">
            Encerrar orçamento
          </button>
        </Modal>
      )}
    </div>
  );
}
