"use client";

import Chegada from "./Chegada";
import { useSessao } from "../sessao";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Ban,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  Loader2,
  MapPin,
  MessageCircle,
  Pencil,
  Play,
  RotateCcw,
  ShieldCheck,
  Snowflake,
  Star,
  ThumbsUp,
  Trash2,
  Wallet,
} from "lucide-react";
import { linkWhatsapp, nomeEquipamento } from "@/lib/sistema/clientes";
import { dataBR, dinheiro, hojeISO } from "@/lib/sistema/formato";
import { reduzirImagem } from "@/lib/sistema/imagem";
import {
  EMPRESA,
  FORMAS_RECEBIMENTO,
  STATUS,
  linkPublico,
  mensagemCobranca,
  mensagemConfirmacao,
  mensagemOrcamento,
  mensagemRecibo,
  mensagemRetomada,
  orcamentoVencido,
  totalItens,
  type ChecklistItem,
  type Ordem,
  type OrdemPublica,
} from "@/lib/sistema/ordens";
import { gerarPdfOrdem } from "@/lib/sistema/osPdf";
import { GOOGLE_REVIEWS_URL } from "@/lib/constants";
import { Carregando, Chip, ErroApi, Modal, api, lerQuemLancou, salvarQuemLancou } from "../financeiro/comum";
import { usePessoas } from "../usePessoas";
import { AvisoConflito, CartaoTecnicos, SeletorTecnicos } from "./Tecnicos";
import Assinatura from "./Assinatura";

type OrdemCompleta = Ordem & { recibo_assinatura: string | null };

const pad = (n: number) => String(n).padStart(2, "0");
const quando = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";

const LINK_AVALIACAO_PADRAO = GOOGLE_REVIEWS_URL;

export default function DetalheOrdem({ id }: { id: number }) {
  const { admin } = useSessao();
  const router = useRouter();
  const pessoas = usePessoas();
  const [abertoEm] = useState(() => Date.now());
  const [o, setO] = useState<OrdemCompleta | null>(null);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [rodada, setRodada] = useState(0);
  const [modal, setModal] = useState<null | "agendar" | "concluir" | "pago" | "assinar">(null);
  const [aviso, setAviso] = useState("");
  const [erroAcao, setErroAcao] = useState("");
  // avisos de estoque insuficiente deixados pela tela de edição
  const [avisosEstoque, setAvisosEstoque] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      return JSON.parse(sessionStorage.getItem("avisos_estoque") ?? "[]");
    } catch {
      return [];
    }
  });
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState<null | "cancelar" | "excluir" | "desfazer">(null);
  const [linkAvaliacao, setLinkAvaliacao] = useState(LINK_AVALIACAO_PADRAO);
  const recarregar = useCallback(() => setRodada((r) => r + 1), []);

  useEffect(() => {
    let ativo = true;
    api<{ ordem: OrdemCompleta }>(`/api/sis/ordens/${id}`)
      .then((j) => ativo && setO(j.ordem))
      .catch((e) => ativo && setErro(e instanceof ErroApi ? e : new ErroApi("Erro inesperado.", 500)));
    return () => {
      ativo = false;
    };
  }, [id, rodada]);

  useEffect(() => {
    sessionStorage.removeItem("avisos_estoque");
  }, []);

  useEffect(() => {
    api<{ valores: Record<string, string> }>("/api/sis/config")
      .then((j) => j.valores.link_avaliacao_google && setLinkAvaliacao(j.valores.link_avaliacao_google))
      .catch(() => {});
  }, []);

  if (erro) return <div className="cartao p-6 text-sm text-negativo">{erro.message}</div>;
  if (!o) return <Carregando />;

  const link = typeof window !== "undefined" ? linkPublico(window.location.origin, o.token_publico) : "";
  const endereco = [o.cliente_endereco, o.cliente_bairro, o.cliente_cidade].filter(Boolean).join(", ");
  const encerrado = o.status === "concluido" || o.status === "cancelado";
  const primeiro = o.cliente_nome.split(" ")[0];

  async function acao(corpo: Record<string, unknown>, msgOk?: string) {
    setErroAcao("");
    setOcupado(true);
    try {
      const r = await api<{ avisos?: string[] }>(`/api/sis/ordens/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ lancado_por_id: Number(lerQuemLancou()) || null, ...corpo }),
      });
      setAvisosEstoque(r.avisos ?? []);
      if (msgOk) setAviso(msgOk);
      setConfirmar(null);
      recarregar();
    } catch (e) {
      setErroAcao(e instanceof Error ? e.message : "Erro.");
    } finally {
      setOcupado(false);
    }
  }

  async function excluir() {
    try {
      await api(`/api/sis/ordens/${id}`, { method: "DELETE" });
      router.push("/sistema/agenda");
    } catch (e) {
      setErroAcao(e instanceof Error ? e.message : "Erro.");
    }
  }

  function publica(): OrdemPublica {
    return {
      numero: o!.id,
      tipo_servico: o!.tipo_servico,
      descricao: o!.descricao,
      status: o!.status,
      cliente_nome: o!.cliente_nome,
      endereco: endereco || null,
      agendado_para: o!.agendado_para,
      tecnico_nome: o!.tecnico_nome,
      itens: o!.itens,
      desconto: o!.desconto,
      valor_total: o!.valor_total,
      forma_pagamento: o!.forma_pagamento,
      validade_dias: o!.validade_dias,
      garantia_dias: o!.garantia_dias,
      garantia_ate: o!.garantia_ate,
      checklist: o!.checklist,
      observacao_cliente: o!.observacao_cliente,
      criado_em: o!.criado_em,
      concluido_em: o!.concluido_em,
      pago: o!.pago,
      pago_em: o!.pago_em,
      aprovado_em: o!.aprovado_em,
      aprovado_por_nome: o!.aprovado_por_nome,
      recibo_assinado_em: o!.recibo_assinado_em,
      recibo_assinado_por: o!.recibo_assinado_por,
      recibo_assinatura: o!.recibo_assinatura,
      equipamentos: (o!.equipamentos ?? []).map((e) => nomeEquipamento(e)),
      materiais: (o!.materiais ?? []).map((m) => ({ nome: m.nome, unidade: m.unidade, qtd: m.qtd })),
      fotos: o!.fotos ?? [],
    };
  }

  async function pdf() {
    setOcupado(true);
    try {
      await gerarPdfOrdem(publica(), o!.status === "concluido" ? "recibo" : "orcamento", (f) => `/api/sis/fotos/${f}`);
    } finally {
      setOcupado(false);
    }
  }

  function abrirZap(texto: string) {
    window.open(linkWhatsapp(o!.cliente_telefone, texto), "_blank", "noopener");
  }

  const passos = [
    { nome: "Orçamento", feito: true },
    { nome: "Aprovado", feito: Boolean(o.aprovado_em) || ["aprovado", "agendado", "em_andamento", "concluido"].includes(o.status) },
    { nome: "Concluído", feito: o.status === "concluido" },
    { nome: "Pago", feito: o.pago && o.status === "concluido" },
    { nome: "Assinado", feito: Boolean(o.recibo_assinado_em) },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/sistema/agenda" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500">
        <ArrowLeft size={16} /> Agenda
      </Link>

      {/* Cabeçalho */}
      <div className="cartao p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="valor text-xs font-medium text-slate-500">Nº {String(o.id).padStart(5, "0")}</p>
            <h1 className="text-2xl font-semibold text-tinta">{o.tipo_servico}</h1>
            <Link href={`/sistema/clientes/${o.cliente_id}`} className="font-medium text-marca">
              {o.cliente_nome}
            </Link>
            {endereco && <p className="text-sm text-slate-500">{endereco}</p>}
          </div>
          <span className={`shrink-0 selo ${STATUS[o.status].cor}`}>{STATUS[o.status].nome}</span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
          <span className="valor text-2xl font-semibold text-tinta">{dinheiro(o.valor_total)}</span>
          {o.agendado_para && (
            <span className="flex items-center gap-1">
              <CalendarClock size={15} /> {quando(o.agendado_para)}
            </span>
          )}
          {o.tecnico_nome && <span>
              {o.tecnicos.length > 1 ? "Técnicos" : "Técnico"}: {o.tecnico_nome}
            </span>}
        </div>

        {/* Andamento */}
        {o.status !== "cancelado" && (
          <ol className="mt-5 grid grid-cols-5 gap-1 text-[10px] font-medium sm:text-[11px]" aria-label="Andamento do serviço">
            {passos.map((p) => (
              <li key={p.nome} className={`flex flex-col gap-1.5 ${p.feito ? "text-tinta" : "text-slate-400"}`}>
                <span className={`h-1 w-full rounded-full ${p.feito ? "bg-marca" : "bg-slate-200"}`} />
                <span className="flex items-center gap-1 truncate">
                  {p.feito ? <CheckCircle2 size={12} className="hidden shrink-0 text-marca sm:block" /> : <Circle size={12} className="hidden shrink-0 sm:block" />}
                  <span className="truncate">{p.nome}</span>
                </span>
              </li>
            ))}
          </ol>
        )}

        <div className="mt-5 flex flex-wrap gap-2 border-t border-linha pt-4">
          <button onClick={() => abrirZap(`Olá, ${primeiro}! Aqui é da ${EMPRESA.nome}. `)} className="btn-secundario">
            <MessageCircle size={16} className="text-positivo" /> WhatsApp
          </button>
          <a
            href={endereco ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco)}` : undefined}
            target="_blank"
            rel="noopener noreferrer"
            className={`btn-secundario ${endereco ? "" : "pointer-events-none opacity-50"}`}
          >
            <MapPin size={16} className="text-slate-500" /> Mapa
          </a>
          <button onClick={pdf} disabled={ocupado} className="btn-secundario">
            <Download size={16} className="text-slate-500" /> {o.status === "concluido" ? "Recibo em PDF" : "PDF"}
          </button>
        </div>
      </div>

      {aviso && (
        <p className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm font-medium text-positivo">
          <Check size={16} /> {aviso}
        </p>
      )}
      {erroAcao && <p className="rounded-lg bg-red-50 p-3 text-sm text-negativo">{erroAcao}</p>}
      {avisosEstoque.length > 0 && (
        <div className="rounded-lg bg-amber-50 p-3 text-sm text-alerta">
          <p className="font-medium">Estoque insuficiente (a saída foi feita e o saldo ficou negativo):</p>
          <ul className="mt-1 list-disc pl-5">
            {avisosEstoque.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
          <Link href="/sistema/estoque" className="mt-1 inline-block font-medium underline">
            Conferir o estoque
          </Link>
        </div>
      )}

      {["aprovado", "agendado", "em_andamento"].includes(o.status) && (
        <Chegada
          ordemId={o.id}
          cliente={o.cliente_nome}
          telefone={o.cliente_telefone}
          tecnicos={o.tecnicos.map((t) => t.nome)}
          servico={o.tipo_servico}
          onMudou={recarregar}
        />
      )}

      {/* Próximo passo */}
      <div className="cartao space-y-2.5 p-4 sm:p-5">
        <h2 className="text-[15px] font-semibold">Próximo passo</h2>

        {o.status === "orcamento" && (
          <>
            <BotaoGrande onClick={() => abrirZap(mensagemOrcamento(o, link))} icone={MessageCircle}>
              Enviar orçamento no WhatsApp
            </BotaoGrande>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => acao({ acao: "aprovar" }, "Orçamento marcado como aprovado.")} className="btn-secundario justify-center py-3">
                <ThumbsUp size={16} /> Cliente aprovou
              </button>
              <button onClick={() => setModal("agendar")} className="btn-secundario justify-center py-3">
                <CalendarClock size={16} /> Agendar
              </button>
            </div>
            {abertoEm - new Date(o.criado_em).getTime() > 864e5 && (
              <button
                onClick={() => {
                  abrirZap(mensagemRetomada(o, link));
                  acao({ acao: "retomada" });
                }}
                className="btn-secundario w-full justify-center py-3"
              >
                <MessageCircle size={16} /> Retomar conversa do orçamento
              </button>
            )}
            {(orcamentoVencido(o) || o.retomada_em) && (
              <p className="text-xs text-alerta">
                {[orcamentoVencido(o) ? "A validade deste orçamento já passou." : "", o.retomada_em ? `Última retomada em ${new Date(o.retomada_em).toLocaleDateString("pt-BR")}.` : ""]
                  .filter(Boolean)
                  .join(" ")}
              </p>
            )}
            <p className="text-xs text-slate-500">Quando o cliente aprovar pelo link, a situação muda sozinha.</p>
          </>
        )}

        {o.status === "aprovado" && (
          <>
            <BotaoGrande onClick={() => setModal("agendar")} icone={CalendarClock}>
              Agendar serviço
            </BotaoGrande>
            <button onClick={() => acao({ acao: "iniciar" })} className="btn-secundario w-full justify-center py-3">
              <Play size={16} /> Começar agora
            </button>
          </>
        )}

        {o.status === "agendado" && (
          <>
            <BotaoGrande onClick={() => acao({ acao: "iniciar" })} icone={Play}>
              Começar serviço
            </BotaoGrande>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  abrirZap(mensagemConfirmacao(o));
                  acao({ acao: "confirmacao" });
                }}
                className="btn-secundario justify-center py-3"
              >
                <MessageCircle size={16} /> {o.confirmacao_enviada_em ? "Confirmar de novo" : "Confirmar horário"}
              </button>
              <button onClick={() => setModal("agendar")} className="btn-secundario justify-center py-3">
                <CalendarClock size={16} /> Reagendar
              </button>
            </div>
          </>
        )}

        {o.status === "em_andamento" && (
          <BotaoGrande onClick={() => setModal("concluir")} icone={CheckCircle2}>
            Concluir serviço
          </BotaoGrande>
        )}

        {o.status === "concluido" && !o.pago && (
          <>
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-alerta">
              Pagamento pendente: {dinheiro(o.valor_total)} (está em &ldquo;a receber&rdquo; no Financeiro).
            </p>
            <BotaoGrande onClick={() => setModal("pago")} icone={Wallet}>
              Confirmar pagamento
            </BotaoGrande>
            <button onClick={() => abrirZap(mensagemCobranca(o, link))} className="btn-secundario w-full justify-center py-3">
              <MessageCircle size={16} /> Enviar link para o cliente pagar
            </button>
          </>
        )}

        {o.status === "concluido" && o.pago && !o.recibo_assinado_em && (
          <>
            <BotaoGrande onClick={() => abrirZap(mensagemRecibo(o, link))} icone={MessageCircle}>
              Enviar recibo no WhatsApp
            </BotaoGrande>
            <button onClick={() => setModal("assinar")} className="btn-secundario w-full justify-center py-3">
              <Pencil size={16} /> Cliente assina aqui no celular
            </button>
          </>
        )}

        {o.recibo_assinado_em && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4">
            <CheckCircle2 className="shrink-0 text-positivo" size={22} />
            <div className="min-w-40 flex-1">
              <p className="text-sm font-medium text-tinta">Recibo assinado</p>
              <p className="text-xs text-slate-600">
                por {o.recibo_assinado_por} em {new Date(o.recibo_assinado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
              </p>
            </div>
            {o.recibo_assinatura && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={o.recibo_assinatura} alt="Assinatura do cliente" className="h-12 shrink-0 rounded bg-white px-2" />
            )}
          </div>
        )}

        {o.status === "concluido" && (
          <>
            {o.garantia_ate && (
              <p className="flex items-center gap-2 text-sm text-slate-600">
                <ShieldCheck size={16} className="text-positivo" /> Garantia até {dataBR(o.garantia_ate)}
              </p>
            )}
            <button
              onClick={() => {
                abrirZap(
                  `Olá, ${primeiro}! Obrigado por escolher a ${EMPRESA.nome} 💙\n\nSe gostou do atendimento, pode deixar sua avaliação no Google? Leva 1 minutinho e ajuda muito o nosso trabalho:\n${linkAvaliacao}`,
                );
                acao({ acao: "avaliacao" });
              }}
              className="btn-secundario w-full justify-center py-3"
            >
              <Star size={16} className="text-amber-500" /> {o.avaliacao_pedida_em ? "Pedir avaliação de novo" : "Pedir avaliação no Google"}
            </button>
          </>
        )}

        {o.status === "cancelado" && (
          <button onClick={() => acao({ acao: "reabrir" })} className="btn-secundario w-full justify-center py-3">
            <RotateCcw size={16} /> Reabrir
          </button>
        )}

        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          <button
            onClick={() => {
              navigator.clipboard?.writeText(link);
              setAviso("Link do cliente copiado.");
            }}
            className="btn-secundario px-3 py-1.5 text-xs"
          >
            <Copy size={14} /> Copiar link do cliente
          </button>
          {!encerrado && (
            <Link href={`/sistema/os/${id}/editar`} className="btn-secundario px-3 py-1.5 text-xs">
              <Pencil size={14} /> Editar
            </Link>
          )}
        </div>
      </div>

      {/* Quem faz o serviço */}
      <CartaoTecnicos ordem={o} pessoas={pessoas} onMudou={recarregar} />

      {/* Itens */}
      <div className="cartao p-4 sm:p-5">
        <h2 className="text-[15px] font-semibold">Itens</h2>
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {o.itens.map((i, k) => (
            <li key={k} className="flex justify-between gap-3 py-2">
              <span className="text-slate-700">
                {i.qtd !== 1 && <b>{String(i.qtd).replace(".", ",")}× </b>}
                {i.descricao}
              </span>
              <span className="shrink-0 font-medium">{dinheiro(i.qtd * i.valor_unit)}</span>
            </li>
          ))}
          {o.desconto > 0 && (
            <li className="flex justify-between py-2 text-slate-500">
              <span>Desconto (subtotal {dinheiro(totalItens(o.itens))})</span>
              <span>– {dinheiro(o.desconto)}</span>
            </li>
          )}
        </ul>
        {(o.equipamentos?.length ?? 0) > 0 && (
          <div className="mt-3 space-y-1 border-t border-slate-100 pt-3">
            {o.equipamentos!.map((e) => (
              <p key={e.id} className="flex items-center gap-2 text-sm text-slate-600">
                <Snowflake size={14} className="text-marca" /> {nomeEquipamento(e)}
              </p>
            ))}
          </div>
        )}
        {o.descricao && <p className="mt-3 whitespace-pre-line text-sm text-slate-600">{o.descricao}</p>}
      </div>

      {/* Materiais */}
      {(o.materiais?.length ?? 0) > 0 && <Materiais ordem={o} admin={admin} />}

      {/* Checklist + observação do técnico */}
      {(o.checklist.length > 0 || !encerrado) && (
        <Checklist ordem={o} bloqueado={o.status === "concluido"} onSalvo={recarregar} />
      )}

      {/* Fotos */}
      <Fotos ordem={o} bloqueado={Boolean(o.recibo_assinado_em)} onMudou={recarregar} />

      {/* Ações de risco */}
      <div className="flex flex-wrap justify-center gap-3 pb-4 text-sm">
        {o.status === "concluido" && !o.recibo_assinado_em && (
          confirmar === "desfazer" ? (
            <button onClick={() => acao({ acao: "desfazer_conclusao" }, "Conclusão desfeita. O lançamento no financeiro foi removido.")} className="btn-perigo">
              Confirmar: desfazer conclusão
            </button>
          ) : (
            <button onClick={() => setConfirmar("desfazer")} className="inline-flex items-center gap-1 text-slate-400 hover:text-negativo">
              <RotateCcw size={14} /> Desfazer conclusão
            </button>
          )
        )}
        {!encerrado &&
          (confirmar === "cancelar" ? (
            <button onClick={() => acao({ acao: "cancelar" })} className="btn-perigo">
              Confirmar cancelamento
            </button>
          ) : (
            <button onClick={() => setConfirmar("cancelar")} className="inline-flex items-center gap-1 text-slate-400 hover:text-negativo">
              <Ban size={14} /> Cancelar serviço
            </button>
          ))}
        {!admin ? null : confirmar === "excluir" ? (
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-negativo">
                {o.status === "concluido" ? "Apaga também a entrada no Financeiro e devolve as peças e materiais ao estoque." : "Não dá para desfazer."}
              </span>
              <button onClick={excluir} className="btn-perigo">
                Confirmar exclusão
              </button>
            </span>
          ) : (
            <button onClick={() => setConfirmar("excluir")} className="inline-flex items-center gap-1 text-slate-400 hover:text-negativo">
              <Trash2 size={14} /> Excluir
            </button>
          )}
      </div>

      {modal === "agendar" && <ModalAgendar ordem={o} pessoas={pessoas} onFechar={() => setModal(null)} onSalvo={() => { setModal(null); setAviso("Serviço agendado."); recarregar(); }} />}
      {modal === "concluir" && <ModalConcluir ordem={o} pessoas={pessoas} onFechar={() => setModal(null)} onSalvo={(av) => { setModal(null); setAvisosEstoque(av); setAviso("Serviço concluído! A entrada já está no Financeiro."); recarregar(); }} />}
      {modal === "pago" && <ModalPago ordem={o} onFechar={() => setModal(null)} onSalvo={() => { setModal(null); setAviso("Pagamento confirmado."); recarregar(); }} />}
      {modal === "assinar" && <ModalAssinar ordem={o} onFechar={() => setModal(null)} onSalvo={() => { setModal(null); setAviso("Recibo assinado."); recarregar(); }} />}
    </div>
  );
}

function Materiais({ ordem, admin }: { ordem: OrdemCompleta; admin: boolean }) {
  const lista = ordem.materiais ?? [];
  const custo = lista.reduce((a, m) => a + m.qtd * m.custo_unit, 0);
  return (
    <div className="cartao p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">Materiais</h2>
        {ordem.status !== "concluido" && (
          <Link href={`/sistema/os/${ordem.id}/editar`} className="text-xs font-medium text-marca">
            Ajustar
          </Link>
        )}
      </div>
      <p className="mt-0.5 text-xs text-slate-500">
        {ordem.estoque_baixado_em
          ? `Saiu do estoque em ${new Date(ordem.estoque_baixado_em).toLocaleDateString("pt-BR")}.`
          : ordem.status === "cancelado"
            ? "Serviço cancelado: nada saiu do estoque."
            : "Sai do estoque sozinho quando o orçamento for aprovado."}{" "}
        O cliente vê a lista sem preços.
      </p>
      <ul className="mt-2 divide-y divide-slate-100 text-sm">
        {lista.map((m) => (
          <li key={m.estoque_item_id} className="flex justify-between gap-3 py-2">
            <span className="text-slate-700">
              <b>
                {m.qtd.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} {m.unidade}
              </b>{" "}
              {m.nome}
            </span>
            <span className={`shrink-0 text-xs ${m.estoque < 0 ? "font-medium text-negativo" : "text-slate-400"}`}>
              estoque: {m.estoque.toLocaleString("pt-BR", { maximumFractionDigits: 3 })}
            </span>
          </li>
        ))}
      </ul>
      {admin && custo > 0 && (
        <p className="mt-2 border-t border-slate-100 pt-2 text-xs text-slate-500">
          Custo dos materiais (só a equipe vê): <b>{dinheiro(ordem.estoque_baixado_em ? ordem.custo_material : custo)}</b>
          {ordem.estoque_baixado_em ? " · inclui peças cobradas do estoque" : ""}
        </p>
      )}
    </div>
  );
}

function BotaoGrande({ onClick, icone: Icone, children }: { onClick: () => void; icone: typeof Check; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="btn-primario min-h-12 w-full text-[15px]">
      <Icone size={18} /> {children}
    </button>
  );
}

// ---------- Checklist ----------

function Checklist({ ordem, bloqueado, onSalvo }: { ordem: OrdemCompleta; bloqueado: boolean; onSalvo: () => void }) {
  const [lista, setLista] = useState<ChecklistItem[]>(ordem.checklist);
  const [obs, setObs] = useState(ordem.observacao_tecnico ?? "");
  const [novo, setNovo] = useState("");
  const [salvo, setSalvo] = useState(true);

  async function salvar(l = lista, ob = obs) {
    await api(`/api/sis/ordens/${ordem.id}`, { method: "PATCH", body: JSON.stringify({ acao: "checklist", checklist: l, observacao_tecnico: ob }) });
    setSalvo(true);
    onSalvo();
  }
  function marcar(k: number) {
    if (bloqueado) return;
    const l = lista.map((c, i) => (i === k ? { ...c, feito: !c.feito } : c));
    setLista(l);
    salvar(l);
  }

  return (
    <div className="cartao p-4 sm:p-5">
      <h2 className="text-[15px] font-semibold">Checklist do serviço</h2>
      <ul className="mt-2 space-y-1">
        {lista.map((c, k) => (
          <li key={k}>
            <button onClick={() => marcar(k)} className="flex w-full items-center gap-3 rounded-lg px-1 py-2 text-left active:bg-slate-50">
              {c.feito ? <CheckCircle2 size={22} className="shrink-0 text-emerald-500" /> : <Circle size={22} className="shrink-0 text-slate-300" />}
              <span className={c.feito ? "text-slate-800" : "text-slate-600"}>{c.item}</span>
            </button>
          </li>
        ))}
      </ul>
      {!bloqueado && (
        <>
          <form
            className="mt-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!novo.trim()) return;
              const l = [...lista, { item: novo.trim(), feito: true }];
              setLista(l);
              setNovo("");
              salvar(l);
            }}
          >
            <input className="campo" placeholder="Outro item feito…" value={novo} onChange={(e) => setNovo(e.target.value)} />
            <button className="btn-secundario px-3">+</button>
          </form>
          <label className="mt-3 block">
            <span className="rotulo">Observação do técnico (interna)</span>
            <textarea
              className="campo min-h-[56px]"
              value={obs}
              onChange={(e) => {
                setObs(e.target.value);
                setSalvo(false);
              }}
              onBlur={() => !salvo && salvar(lista, obs)}
            />
          </label>
        </>
      )}
      {bloqueado && ordem.observacao_tecnico && <p className="mt-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{ordem.observacao_tecnico}</p>}
    </div>
  );
}

// ---------- Fotos ----------

function Fotos({ ordem, bloqueado, onMudou }: { ordem: OrdemCompleta; bloqueado: boolean; onMudou: () => void }) {
  const [enviando, setEnviando] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const inputs = { antes: useRef<HTMLInputElement>(null), depois: useRef<HTMLInputElement>(null) };

  async function enviar(etapa: "antes" | "depois", arquivos: FileList | null) {
    if (!arquivos?.length) return;
    setErro("");
    setEnviando(etapa);
    try {
      for (const f of Array.from(arquivos).slice(0, 10)) {
        const dados = await reduzirImagem(f);
        await api(`/api/sis/ordens/${ordem.id}/fotos`, { method: "POST", body: JSON.stringify({ etapa, dados }) });
      }
      onMudou();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao enviar a foto.");
    } finally {
      setEnviando(null);
    }
  }
  async function apagar(fid: number) {
    try {
      await api(`/api/sis/fotos/${fid}`, { method: "DELETE" });
      onMudou();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro.");
    }
  }

  return (
    <div className="cartao p-4 sm:p-5">
      <h2 className="text-[15px] font-semibold">Fotos</h2>
      {(["antes", "depois"] as const).map((et) => {
        const fotos = (ordem.fotos ?? []).filter((f) => f.etapa === et);
        return (
          <div key={et} className="mt-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">{et === "antes" ? "Antes" : "Depois"}</p>
              {!bloqueado && (
                <>
                  <button onClick={() => inputs[et].current?.click()} disabled={enviando !== null} className="btn-secundario px-3 py-1.5 text-xs">
                    {enviando === et ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />} Adicionar
                  </button>
                  <input
                    ref={inputs[et]}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      enviar(et, e.target.files);
                      e.target.value = "";
                    }}
                  />
                </>
              )}
            </div>
            {fotos.length ? (
              <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {fotos.map((f) => (
                  <div key={f.id} className="relative">
                    <a href={`/api/sis/fotos/${f.id}`} target="_blank" rel="noopener noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/sis/fotos/${f.id}`} alt="" className="aspect-square w-full rounded-lg object-cover" />
                    </a>
                    {!bloqueado && (
                      <button onClick={() => apagar(f.id)} className="absolute right-1 top-1 rounded-full bg-black/50 p-1 text-white" aria-label="Apagar foto">
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-sm text-slate-400">Nenhuma foto.</p>
            )}
          </div>
        );
      })}
      {erro && <p className="mt-2 text-sm text-negativo">{erro}</p>}
    </div>
  );
}

// ---------- Modais ----------

type PessoaLista = ReturnType<typeof usePessoas>;

function ModalAgendar({ ordem, pessoas, onFechar, onSalvo }: { ordem: OrdemCompleta; pessoas: PessoaLista; onFechar: () => void; onSalvo: () => void }) {
  const d0 = ordem.agendado_para ? new Date(ordem.agendado_para) : null;
  const [data, setData] = useState(d0 ? `${d0.getFullYear()}-${pad(d0.getMonth() + 1)}-${pad(d0.getDate())}` : hojeISO());
  const [hora, setHora] = useState(d0 ? `${pad(d0.getHours())}:${pad(d0.getMinutes())}` : "08:00");
  const [tecs, setTecs] = useState(ordem.tecnicos.map((t) => t.id));
  const [erro, setErro] = useState("");
  async function salvar() {
    try {
      await api(`/api/sis/ordens/${ordem.id}`, {
        method: "PATCH",
        body: JSON.stringify({ acao: "agendar", agendado_para: new Date(`${data}T${hora}:00`).toISOString(), tecnico_ids: tecs }),
      });
      onSalvo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro.");
    }
  }
  return (
    <Modal titulo="Agendar serviço" onFechar={onFechar} largura="max-w-md">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="rotulo">Dia</span>
            <input type="date" className="campo py-3" value={data} onChange={(e) => setData(e.target.value)} />
          </label>
          <label>
            <span className="rotulo">Hora</span>
            <input type="time" className="campo py-3" value={hora} onChange={(e) => setHora(e.target.value)} step={900} />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          {["08:00", "10:00", "13:30", "15:30"].map((h) => (
            <Chip key={h} ativo={hora === h} onClick={() => setHora(h)}>
              {h}
            </Chip>
          ))}
        </div>
        <SeletorTecnicos pessoas={pessoas} valor={tecs} onChange={setTecs} />
        <AvisoConflito data={data} hora={hora} tecnicos={tecs} ignorar={ordem.id} />
        {erro && <p className="text-sm text-negativo">{erro}</p>}
        <button onClick={salvar} className="btn-primario w-full justify-center py-3.5 text-base">
          <CalendarClock size={18} /> Agendar
        </button>
      </div>
    </Modal>
  );
}

function ModalConcluir({ ordem, pessoas, onFechar, onSalvo }: { ordem: OrdemCompleta; pessoas: PessoaLista; onFechar: () => void; onSalvo: (avisos: string[]) => void }) {
  const [pago, setPago] = useState(true);
  const [forma, setForma] = useState("Pix");
  const [data, setData] = useState(hojeISO());
  const [quem, setQuem] = useState(() => lerQuemLancou());
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const faltam = ordem.checklist.filter((c) => !c.feito).length;
  async function concluir() {
    setErro("");
    setSalvando(true);
    try {
      const r = await api<{ avisos?: string[] }>(`/api/sis/ordens/${ordem.id}/concluir`, {
        method: "POST",
        body: JSON.stringify({ pago, forma_pagamento: pago ? forma : null, data, lancado_por_id: Number(quem) || null }),
      });
      salvarQuemLancou(quem);
      onSalvo(r.avisos ?? []);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro.");
      setSalvando(false);
    }
  }
  return (
    <Modal titulo="Concluir serviço" onFechar={onFechar} largura="max-w-md">
      <div className="space-y-4">
        <p className="text-center text-3xl font-semibold text-tinta">{dinheiro(ordem.valor_total)}</p>
        {faltam > 0 && <p className="rounded-lg bg-amber-50 p-2.5 text-sm text-alerta">{faltam} item(ns) do checklist ainda sem marcar.</p>}
        {ordem.valor_total > 0 && (
          <>
            <div>
              <span className="rotulo">O cliente já pagou?</span>
              <div className="flex flex-wrap gap-2">
                <Chip ativo={pago} onClick={() => setPago(true)}>
                  Sim, já recebi
                </Chip>
                <Chip ativo={!pago} onClick={() => setPago(false)}>
                  Ainda vai pagar
                </Chip>
              </div>
            </div>
            {pago && (
              <div>
                <span className="rotulo">Forma de pagamento</span>
                <div className="flex flex-wrap gap-2">
                  {FORMAS_RECEBIMENTO.map((f) => (
                    <Chip key={f} ativo={forma === f} onClick={() => setForma(f)}>
                      {f}
                    </Chip>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
        <div>
          <span className="rotulo">Quem está registrando</span>
          <div className="flex flex-wrap gap-2">
            {pessoas.filter((p) => p.ativo).map((p) => (
              <Chip key={p.id} ativo={quem === String(p.id)} onClick={() => setQuem(String(p.id))}>
                {p.nome}
              </Chip>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="rotulo">Data</span>
          <input type="date" className="campo" value={data} onChange={(e) => setData(e.target.value)} />
        </label>
        <p className="text-xs text-slate-500">
          Ao concluir: a entrada vai para o Financeiro{pago ? "" : " como a receber"}, a garantia começa a contar, a data de limpeza dos aparelhos é
          atualizada e os materiais saem do estoque (se ainda não saíram na aprovação).
        </p>
        {erro && <p className="text-sm text-negativo">{erro}</p>}
        <button onClick={concluir} disabled={salvando} className="btn-primario min-h-12 w-full text-[15px]">
          {salvando ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />} Concluir
        </button>
      </div>
    </Modal>
  );
}

function ModalPago({ ordem, onFechar, onSalvo }: { ordem: OrdemCompleta; onFechar: () => void; onSalvo: () => void }) {
  const [forma, setForma] = useState(ordem.forma_pagamento ?? "Pix");
  async function salvar() {
    await api(`/api/sis/ordens/${ordem.id}`, { method: "PATCH", body: JSON.stringify({ acao: "marcar_pago", forma_pagamento: forma }) });
    onSalvo();
  }
  return (
    <Modal titulo="Confirmar pagamento" onFechar={onFechar} largura="max-w-md">
      <div className="space-y-4">
        <p className="text-center text-3xl font-semibold text-tinta">{dinheiro(ordem.valor_total)}</p>
        <div className="flex flex-wrap gap-2">
          {FORMAS_RECEBIMENTO.map((f) => (
            <Chip key={f} ativo={forma === f} onClick={() => setForma(f)}>
              {f}
            </Chip>
          ))}
        </div>
        <button onClick={salvar} className="btn-primario min-h-12 w-full text-[15px]">
          <Wallet size={18} /> Recebi o pagamento
        </button>
      </div>
    </Modal>
  );
}

function ModalAssinar({ ordem, onFechar, onSalvo }: { ordem: OrdemCompleta; onFechar: () => void; onSalvo: () => void }) {
  const [nome, setNome] = useState(ordem.cliente_nome);
  const [assinatura, setAssinatura] = useState<string | null>(null);
  const [confirmo, setConfirmo] = useState(false);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  async function salvar() {
    setErro("");
    if (!assinatura) return setErro("Assine no quadro.");
    if (!confirmo) return setErro("Marque a confirmação.");
    setSalvando(true);
    try {
      await api(`/api/sis/ordens/${ordem.id}`, { method: "PATCH", body: JSON.stringify({ acao: "assinar", nome, assinatura }) });
      onSalvo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro.");
      setSalvando(false);
    }
  }
  return (
    <Modal titulo="Assinatura do cliente" onFechar={onFechar} largura="max-w-md">
      <div className="space-y-4">
        <label className="block">
          <span className="rotulo">Nome de quem assina</span>
          <input className="campo py-3" value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <Assinatura onChange={setAssinatura} />
        <label className="flex items-start gap-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} />
          Confirmo que o serviço de {ordem.tipo_servico.toLowerCase()} foi realizado
          {ordem.valor_total > 0 ? ` e que paguei ${dinheiro(ordem.valor_total)}${ordem.forma_pagamento ? ` (${ordem.forma_pagamento})` : ""}` : ""}.
        </label>
        {erro && <p className="text-sm text-negativo">{erro}</p>}
        <button onClick={salvar} disabled={salvando} className="btn-primario min-h-12 w-full text-[15px]">
          {salvando && <Loader2 size={18} className="animate-spin" />} Assinar recibo
        </button>
      </div>
    </Modal>
  );
}
