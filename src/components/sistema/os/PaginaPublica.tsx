"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, Download, Loader2, MessageCircle, ShieldCheck, Snowflake } from "lucide-react";
import MarcaLogo from "../MarcaLogo";
import { EMPRESA, totalItens, type OrdemPublica } from "@/lib/sistema/ordens";
import { gerarPdfOrdem } from "@/lib/sistema/osPdf";
import EtapasCliente from "./EtapasCliente";
import PixCliente from "./PixCliente";
import Assinatura from "./Assinatura";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBR = (iso: string | null) => (iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("pt-BR") : "");
const dataHora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";

export default function PaginaPublica({ token }: { token: string }) {
  const [o, setO] = useState<OrdemPublica | null>(null);
  const [erro, setErro] = useState("");
  const [rodada, setRodada] = useState(0);
  const [nome, setNome] = useState("");
  const [assinatura, setAssinatura] = useState<string | null>(null);
  const [confirmo, setConfirmo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState("");
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const recarregar = useCallback(() => setRodada((r) => r + 1), []);

  useEffect(() => {
    fetch(`/api/publico/os/${token}`, { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.erro ?? "Link inválido.");
        setO(j.ordem);
        setNome((n) => n || j.ordem.cliente_nome);
      })
      .catch((e) => setErro(e.message));
  }, [token, rodada]);

  async function enviar(acao: "aprovar" | "assinar") {
    setMsg("");
    if (acao === "assinar") {
      if (!assinatura) return setMsg("Faça a sua assinatura no quadro.");
      if (!confirmo) return setMsg("Marque a confirmação antes de assinar.");
    }
    setEnviando(true);
    try {
      const r = await fetch(`/api/publico/os/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao, nome, assinatura }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erro ?? "Não foi possível salvar.");
      recarregar();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Erro.");
    } finally {
      setEnviando(false);
    }
  }

  async function baixarPdf() {
    if (!o) return;
    setGerandoPdf(true);
    try {
      await gerarPdfOrdem(o, o.status === "concluido" ? "recibo" : "orcamento", (id) => `/api/publico/os/${token}/foto/${id}`);
    } finally {
      setGerandoPdf(false);
    }
  }

  const zap = `https://wa.me/${EMPRESA.whatsapp}?text=${encodeURIComponent(
    o ? `Olá! Sobre o serviço nº ${o.numero} (${o.tipo_servico}).` : "Olá!",
  )}`;

  return (
    <div className="min-h-dvh">
      <header className="border-b border-linha bg-white px-4 py-3" style={{ paddingTop: "calc(0.75rem + env(safe-area-inset-top))" }}>
        <div className="mx-auto flex max-w-xl items-center justify-between">
          <MarcaLogo altura={36} />
          <a href={zap} target="_blank" rel="noopener noreferrer" className="btn-secundario min-h-9">
            <MessageCircle size={16} className="text-positivo" /> Falar conosco
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-4 p-4 pb-16">
        {erro ? (
          <div className="cartao p-6 text-center text-slate-600">{erro}</div>
        ) : !o ? (
          <div className="flex justify-center py-16">
            <Loader2 className="animate-spin text-slate-400" />
          </div>
        ) : (
          <>
            {/* Situação */}
            <div className="cartao p-5">
              <p className="text-xs font-semibold text-marca">
                {o.status === "concluido" ? "Recibo de serviço" : "Orçamento"} nº {String(o.numero).padStart(5, "0")}
              </p>
              <h1 className="mt-1 text-2xl font-semibold text-tinta">{o.tipo_servico}</h1>
              <p className="text-sm text-slate-500">
                {o.cliente_nome}
                {o.endereco ? ` · ${o.endereco}` : ""}
              </p>
              <p className="mt-4 text-4xl font-semibold text-tinta">{brl(o.valor_total)}</p>

              {o.status === "orcamento" && <p className="mt-1 text-sm text-slate-500">Válido por {o.validade_dias} dias a partir de {dataBR(o.criado_em)}</p>}
              {(o.status === "aprovado" || o.status === "agendado" || o.status === "em_andamento") && (
                <p className="mt-3 flex items-center gap-2 rounded-lg bg-marca-suave px-3 py-2 text-sm text-marca-tinta">
                  <CalendarClock size={16} />
                  {o.status === "em_andamento"
                    ? "Serviço em andamento."
                    : o.agendado_para
                      ? `Agendado para ${dataHora(o.agendado_para)}${o.tecnico_nome ? ` com ${o.tecnico_nome}` : ""}.`
                      : "Orçamento aprovado. Em breve entraremos em contato para agendar."}
                </p>
              )}
              {o.status === "concluido" && o.garantia_ate && (
                <p className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
                  <ShieldCheck size={16} /> Garantia até {dataBR(o.garantia_ate)}
                </p>
              )}
            </div>

            {/* Pagamento em aberto: logo no começo, é o que o cliente veio fazer */}
            {!o.pago && (o.status === "concluido" || o.pix) && (
              <div className="cartao p-5 text-center">
                <p className="font-semibold text-tinta">{o.pix ? "Pagar com Pix" : "Pagamento pendente"}</p>
                {o.pix && <PixCliente pix={o.pix} valor={brl(o.valor_total)} />}
                {o.pix && (
                  <a
                    href={`https://wa.me/${EMPRESA.whatsapp}?text=${encodeURIComponent(`Olá! Paguei o serviço nº ${o.numero} (${brl(o.valor_total)}). Segue o comprovante.`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secundario mt-3 w-full justify-center py-3"
                  >
                    <MessageCircle size={16} className="text-positivo" /> Já paguei, enviar comprovante
                  </a>
                )}
                <p className="mt-3 text-sm text-slate-500">
                  {o.status === "concluido"
                    ? "Assim que o pagamento for confirmado, o recibo fica disponível para assinatura."
                    : "Você pode pagar agora ou combinar o pagamento com a gente."}
                </p>
              </div>
            )}

            {o.status !== "orcamento" && <EtapasCliente o={o} />}

            {/* Itens */}
            <div className="cartao p-5">
              <h2 className="text-[15px] font-semibold">O que está incluso</h2>
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {o.itens.map((i, k) => (
                  <li key={k} className="flex justify-between gap-3 py-2">
                    <span className="text-slate-700">
                      {i.qtd !== 1 && <b>{String(i.qtd).replace(".", ",")}× </b>}
                      {i.descricao}
                    </span>
                    <span className="shrink-0 font-medium text-tinta">{brl(i.qtd * i.valor_unit)}</span>
                  </li>
                ))}
                {o.desconto > 0 && (
                  <li className="flex justify-between py-2 text-positivo">
                    <span>Desconto</span>
                    <span>– {brl(o.desconto)}</span>
                  </li>
                )}
                <li className="flex justify-between pt-3 font-semibold text-tinta">
                  <span>Total</span>
                  <span>{brl(o.valor_total)}</span>
                </li>
              </ul>
              {o.desconto > 0 && <p className="mt-1 text-right text-xs text-slate-400">Subtotal {brl(totalItens(o.itens))}</p>}
              {o.equipamentos.length > 0 && (
                <div className="mt-4 space-y-1">
                  {o.equipamentos.map((e, k) => (
                    <p key={k} className="flex items-center gap-2 text-sm text-slate-600">
                      <Snowflake size={14} className="text-marca" /> {e}
                    </p>
                  ))}
                </div>
              )}
              {o.descricao && <p className="mt-3 whitespace-pre-line text-sm text-slate-600">{o.descricao}</p>}
              {o.observacao_cliente && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{o.observacao_cliente}</p>}
              {o.status !== "concluido" && o.garantia_dias > 0 && (
                <p className="mt-3 text-sm text-slate-500">Garantia de {o.garantia_dias} dias após a conclusão.</p>
              )}
            </div>

            {/* Materiais: só descrição e quantidade, sem preço */}
            {(o.materiais?.length ?? 0) > 0 && (
              <div className="cartao p-5">
                <h2 className="text-[15px] font-semibold">
                  {o.status === "concluido" ? "Materiais utilizados" : "Materiais que serão utilizados"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">Já inclusos no valor do serviço.</p>
                <ul className="mt-3 divide-y divide-slate-100 text-sm">
                  {o.materiais.map((m, k) => (
                    <li key={k} className="flex justify-between gap-3 py-2">
                      <span className="text-slate-700">{m.nome}</span>
                      <span className="shrink-0 font-medium text-tinta">
                        {m.qtd.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} {m.unidade}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Checklist e fotos (depois de feito) */}
            {o.status === "concluido" && o.checklist.some((c) => c.feito) && (
              <div className="cartao p-5">
                <h2 className="text-[15px] font-semibold">Serviço realizado</h2>
                <ul className="mt-2 grid gap-1.5 text-sm sm:grid-cols-2">
                  {o.checklist
                    .filter((c) => c.feito)
                    .map((c) => (
                      <li key={c.item} className="flex items-center gap-2 text-slate-700">
                        <CheckCircle2 size={16} className="text-emerald-500" /> {c.item}
                      </li>
                    ))}
                </ul>
              </div>
            )}
            {o.fotos.length > 0 && o.status === "concluido" && (
              <div className="cartao p-5">
                <h2 className="text-[15px] font-semibold">Fotos do serviço</h2>
                {(["antes", "depois"] as const).map((et) =>
                  o.fotos.some((f) => f.etapa === et) ? (
                    <div key={et} className="mt-3">
                      <p className="text-xs font-medium text-slate-500">{et === "antes" ? "Antes" : "Depois"}</p>
                      <div className="mt-1.5 grid grid-cols-3 gap-2">
                        {o.fotos
                          .filter((f) => f.etapa === et)
                          .map((f) => (
                            <a key={f.id} href={`/api/publico/os/${token}/foto/${f.id}`} target="_blank" rel="noopener noreferrer">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={`/api/publico/os/${token}/foto/${f.id}`} alt="" className="aspect-square w-full rounded-lg object-cover" />
                            </a>
                          ))}
                      </div>
                    </div>
                  ) : null,
                )}
              </div>
            )}

            {/* Ação do cliente */}
            {o.status === "orcamento" && (
              <div className="cartao space-y-3 p-5">
                <h2 className="text-lg font-semibold text-tinta">Aprovar orçamento</h2>
                <label className="block">
                  <span className="rotulo">Seu nome</span>
                  <input className="campo py-3" value={nome} onChange={(e) => setNome(e.target.value)} />
                </label>
                {msg && <p className="text-sm text-negativo">{msg}</p>}
                <button onClick={() => enviar("aprovar")} disabled={enviando} className="flex w-full items-center justify-center gap-2 rounded-xl bg-marca py-4 text-lg font-semibold text-white disabled:opacity-60">
                  {enviando && <Loader2 size={20} className="animate-spin" />} Aprovar orçamento
                </button>
                <p className="text-center text-xs text-slate-400">Depois de aprovar, a gente combina o melhor dia com você.</p>
              </div>
            )}
            {/* no orçamento, as etapas vêm depois do botão de aprovar */}
            {o.status === "orcamento" && <EtapasCliente o={o} />}
            {o.aprovado_em && o.status !== "concluido" && (
              <p className="text-center text-sm text-positivo">
                Orçamento aprovado{o.aprovado_por_nome ? ` por ${o.aprovado_por_nome}` : ""} em {dataBR(o.aprovado_em)}
              </p>
            )}

            {o.status === "concluido" && o.pago && !o.recibo_assinado_em && (
              <div className="cartao space-y-4 p-5">
                <div>
                  <h2 className="text-lg font-semibold text-tinta">Assinar recibo</h2>
                  <p className="text-sm text-slate-500">Confira os dados acima e assine para confirmar.</p>
                </div>
                <label className="block">
                  <span className="rotulo">Seu nome</span>
                  <input className="campo py-3" value={nome} onChange={(e) => setNome(e.target.value)} />
                </label>
                <Assinatura onChange={setAssinatura} />
                <label className="flex items-start gap-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                  <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} />
                  Confirmo que o serviço de {o.tipo_servico.toLowerCase()} foi realizado
                  {o.valor_total > 0 ? ` e que paguei ${brl(o.valor_total)}${o.forma_pagamento ? ` (${o.forma_pagamento})` : ""}` : ""}.
                </label>
                {msg && <p className="text-sm text-negativo">{msg}</p>}
                <button onClick={() => enviar("assinar")} disabled={enviando} className="btn-primario min-h-12 w-full text-base">
                  {enviando && <Loader2 size={20} className="animate-spin" />} Assinar recibo
                </button>
              </div>
            )}

            {o.recibo_assinado_em && (
              <div className="cartao p-5 text-center">
                <CheckCircle2 size={28} className="mx-auto text-positivo" />
                <p className="mt-2 text-lg font-semibold text-tinta">Recibo assinado</p>
                <p className="text-sm text-slate-500">
                  por {o.recibo_assinado_por} em {new Date(o.recibo_assinado_em).toLocaleString("pt-BR")}
                </p>
                {o.recibo_assinatura && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={o.recibo_assinatura} alt="Assinatura" className="mx-auto mt-3 h-20" />
                )}
              </div>
            )}

            <button onClick={baixarPdf} disabled={gerandoPdf} className="btn-secundario w-full justify-center py-3 text-base">
              {gerandoPdf ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
              Baixar {o.status === "concluido" ? "recibo" : "orçamento"} em PDF
            </button>

            <p className="pt-2 text-center text-xs text-slate-400">
              {EMPRESA.nome} · {EMPRESA.cidade} · {EMPRESA.telefone}
            </p>
          </>
        )}
      </main>
    </div>
  );
}
