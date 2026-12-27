"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, CheckCircle2, ChevronRight, FileText, MapPin, MessageCircle, Plus } from "lucide-react";
import { dataBR, dinheiro } from "@/lib/sistema/formato";
import { linkWhatsapp } from "@/lib/sistema/clientes";
import { TOTAL_PASSOS, type SituacaoFollowup } from "@/lib/sistema/followup";
import { MARCA } from "@/lib/sistema/marca";
import { STATUS, type StatusOrdem } from "@/lib/sistema/ordens";
import { Carregando, ErroApi, SemBanco, api } from "./financeiro/comum";
import InstalarApp from "./InstalarApp";
import Notificacoes from "./Notificacoes";
import { Painel, VerTudo } from "./ui";
import { useSessao } from "./sessao";

interface ItemFila {
  id: string;
  tom: "negativo" | "alerta" | "info";
  titulo: string;
  detalhe: string;
  href: string;
  acao: string;
}

interface DadosPainel {
  hoje: Array<{
    id: number;
    tipo_servico: string;
    status: StatusOrdem;
    agendado_para: string;
    valor_total: number;
    cliente_id: number;
    cliente: string;
    bairro: string | null;
    telefone: string | null;
    tecnico: string | null;
  }>;
  fila: ItemFila[];
  mes: { entradas: number; saidas: number; a_pagar: number; a_receber: number } | null;
  caixinhas: number | null;
  limpezas: Array<{ id: number; nome: string; ultima: string; proxima: string; na_hora: boolean; total: number }>;
  followups: Array<{ id: number; nome: string; tipo_servico: string; retomadas: number; situacao: SituacaoFollowup; dia: string; total: number }>;
  leads: Array<{ id: number; nome: string; telefone: string | null; origem: string | null; criado_em: string }>;
}

const TOM = {
  negativo: "bg-negativo",
  alerta: "bg-amber-500",
  info: "bg-marca",
};

function saudacao() {
  const h = new Date().getHours();
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

export default function Inicio() {
  const [p, setP] = useState<DadosPainel | null>(null);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [cab, setCab] = useState({ ola: "", data: "" });
  const eu = useSessao();
  const primeiroNome = eu.nome.split(" ")[0] ?? "";

  useEffect(() => {
    const t = setTimeout(() => {
      const d = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
      setCab({ ola: saudacao(), data: d.charAt(0).toUpperCase() + d.slice(1) });
    }, 0);
    api<DadosPainel>("/api/sis/painel")
      .then(setP)
      .catch((e) => setErro(e instanceof ErroApi ? e : new ErroApi("Erro inesperado.", 500)));
    return () => clearTimeout(t);
  }, []);

  const mesNome = new Date().toLocaleDateString("pt-BR", { month: "long" });
  const resultado = p?.mes ? p.mes.entradas - p.mes.saidas : 0;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">{cab.data}&nbsp;</p>
          <h1 className="text-2xl font-semibold sm:text-[28px]">
            {cab.ola}
            {primeiroNome && cab.ola ? `, ${primeiroNome}` : ""}
          </h1>
        </div>
        <div className="hidden gap-2 sm:flex">
          <Link href="/sistema/os/nova" className="btn-primario">
            <FileText size={16} /> Novo orçamento
          </Link>
          <Link href="/sistema/clientes?novo=1" className="btn-secundario">
            <Plus size={16} /> Cliente
          </Link>
        </div>
      </header>

      <InstalarApp />
      <Notificacoes variante="faixa" />

      {erro ? (
        erro.codigo === "SEM_BANCO" ? <SemBanco /> : <div className="cartao p-6 text-sm text-negativo">{erro.message}</div>
      ) : !p ? (
        <Carregando />
      ) : (
        <>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            {/* O que precisa de atenção, do mais urgente para o menos */}
            <Painel
              titulo="Precisa de você"
              descricao={p.fila.length ? "Do mais urgente para o menos urgente" : undefined}
              semPadding
            >
              {p.fila.length === 0 ? (
                <div className="flex items-center gap-3 px-5 py-6">
                  <CheckCircle2 size={22} className="shrink-0 text-positivo" />
                  <div>
                    <p className="text-sm font-medium text-tinta">Tudo em dia</p>
                    <p className="text-sm text-slate-500">Sem lembretes, contas vencidas ou serviços para agendar.</p>
                  </div>
                </div>
              ) : (
                <ul>
                  {p.fila.map((f) => (
                    <li key={f.id} className="border-b border-linha last:border-b-0">
                      <Link href={f.href} className="group flex items-center gap-3 px-4 py-3.5 hover:bg-slate-50 sm:px-5">
                        <span className={`h-9 w-1 shrink-0 rounded-full ${TOM[f.tom]}`} aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-tinta">{f.titulo}</span>
                          <span className="block truncate text-xs text-slate-500">{f.detalhe}</span>
                        </span>
                        <span className="hidden shrink-0 text-sm font-medium text-marca group-hover:underline sm:inline">{f.acao}</span>
                        <ChevronRight size={16} className="shrink-0 text-slate-400 sm:hidden" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Painel>

            {/* Serviços de hoje em ordem de horário */}
            <Painel
              titulo="Hoje"
              descricao={p.hoje.length ? `${p.hoje.length} ${p.hoje.length === 1 ? "serviço marcado" : "serviços marcados"}` : undefined}
              acao={<VerTudo href="/sistema/agenda">Agenda</VerTudo>}
              semPadding
            >
              {p.hoje.length === 0 ? (
                <div className="px-5 py-6">
                  <p className="text-sm text-slate-500">Nenhum serviço marcado para hoje.</p>
                  <Link href="/sistema/agenda?aba=abertos" className="link mt-1 inline-block text-sm">
                    Ver serviços sem data
                  </Link>
                </div>
              ) : (
                <ol className="relative px-4 py-2 sm:px-5">
                  {p.hoje.map((o) => (
                    <li key={o.id} className="relative flex gap-3 py-2.5">
                      <span className="valor w-11 shrink-0 pt-0.5 text-sm font-semibold text-tinta">{hora(o.agendado_para)}</span>
                      <Link href={`/sistema/os/${o.id}`} className="min-w-0 flex-1 rounded-lg border border-linha px-3 py-2.5 hover:border-slate-300">
                        <span className="flex items-start justify-between gap-2">
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium text-tinta">{o.cliente}</span>
                            <span className="block truncate text-xs text-slate-500">
                              {o.tipo_servico}
                              {o.tecnico ? ` · ${o.tecnico}` : ""}
                            </span>
                          </span>
                          <span className={`selo ${STATUS[o.status].cor}`}>{STATUS[o.status].nome}</span>
                        </span>
                        {o.bairro && (
                          <span className="mt-1.5 flex items-center gap-1 text-xs text-slate-500">
                            <MapPin size={12} /> {o.bairro}
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </Painel>
          </div>

          {/* O mês em números (só administrador) */}
          {p.mes && (
          <Link href="/sistema/financeiro" className="cartao group block">
            <div className="flex items-center justify-between px-4 pt-4 sm:px-5">
              <h2 className="text-[15px] font-semibold first-letter:uppercase">{mesNome} até agora</h2>
              <span className="flex items-center gap-0.5 text-sm font-medium text-marca group-hover:underline">
                Financeiro <ChevronRight size={15} />
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-y-4 px-4 py-4 sm:grid-cols-4 sm:divide-x sm:divide-linha sm:px-0">
              <Numero rotulo="Entradas" valor={dinheiro(p.mes.entradas)} cor="text-positivo" />
              <Numero rotulo="Saídas" valor={dinheiro(p.mes.saidas)} cor="text-negativo" />
              <Numero rotulo="Resultado" valor={dinheiro(resultado)} cor={resultado < 0 ? "text-negativo" : "text-tinta"} />
              <Numero rotulo="Nas caixinhas" valor={dinheiro(p.caixinhas ?? 0)} />
            </dl>
            {(p.mes.a_pagar > 0 || p.mes.a_receber > 0) && (
              <p className="border-t border-linha px-4 py-2.5 text-xs text-slate-500 sm:px-5">
                Ainda pendente neste mês: {dinheiro(p.mes.a_pagar)} a pagar e {dinheiro(p.mes.a_receber)} a receber
              </p>
            )}
          </Link>
          )}

          {/* Follow-up: com quem falar hoje e quem vem aí */}
          {p.followups.length > 0 && (
            <Painel
              titulo="Follow-up de orçamentos"
              descricao="Quem recebeu orçamento e ainda não respondeu"
              acao={<VerTudo href="/sistema/agenda?aba=orcamentos">{`Ver todos (${p.followups[0].total})`}</VerTudo>}
              semPadding
            >
              <ul>
                {p.followups.map((f) => (
                  <li key={f.id} className="linha-lista">
                    <Link href={`/sistema/os/${f.id}`} className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-tinta">{f.nome}</p>
                      <p className="truncate text-xs text-slate-500">
                        {f.tipo_servico} · {f.retomadas >= TOTAL_PASSOS ? "contatos feitos" : `contato ${f.retomadas + 1} de ${TOTAL_PASSOS}`}
                      </p>
                    </Link>
                    {f.situacao === "aguardar" ? (
                      <span className="shrink-0 text-xs text-slate-500">
                        falar em <b className="font-semibold text-slate-700">{dataBR(f.dia)}</b>
                      </span>
                    ) : (
                      <Link href="/sistema/agenda?aba=orcamentos" className="btn-secundario min-h-9 shrink-0">
                        {f.situacao === "decidir" ? (
                          "Decidir"
                        ) : (
                          <>
                            <MessageCircle size={16} className="text-positivo" /> Falar
                          </>
                        )}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </Painel>
          )}

          {/* Limpezas: quem lembrar agora e quem vem aí */}
          <Painel
            titulo="Lembretes de limpeza"
            descricao={p.limpezas.length ? "Quem já foi atendido e a data de chamar de novo" : undefined}
            acao={<VerTudo href="/sistema/manutencoes">{p.limpezas.length ? `Ver todos (${p.limpezas[0].total})` : "Lembretes"}</VerTudo>}
            semPadding
          >
            {p.limpezas.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500">Quando uma limpeza for concluída, o cliente aparece aqui sozinho.</p>
            ) : (
              <ul>
                {p.limpezas.map((l) => (
                  <li key={l.id} className="linha-lista">
                    <Link href={`/sistema/clientes/${l.id}`} className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-tinta">{l.nome}</p>
                      <p className="truncate text-xs text-slate-500">Último serviço em {dataBR(l.ultima)}</p>
                    </Link>
                    {l.na_hora ? (
                      <Link href="/sistema/manutencoes" className="btn-secundario min-h-9 shrink-0">
                        <MessageCircle size={16} className="text-positivo" /> Lembrar
                      </Link>
                    ) : (
                      <span className="shrink-0 text-xs text-slate-500">
                        lembrar em <b className="font-semibold text-slate-700">{dataBR(l.proxima)}</b>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Painel>

          {/* Últimos leads */}
          <Painel titulo="Últimos contatos pelo site" acao={<VerTudo href="/sistema/clientes?status=lead">Leads</VerTudo>} semPadding>
            {p.leads.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500">Nenhum lead esperando atendimento.</p>
            ) : (
              <ul>
                {p.leads.map((l) => (
                  <li key={l.id} className="linha-lista">
                    <Link href={`/sistema/clientes/${l.id}`} className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-tinta">{l.nome}</p>
                      <p className="truncate text-xs text-slate-500">
                        {l.origem ?? "Site"} ·{" "}
                        {new Date(l.criado_em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </Link>
                    <Link href={`/sistema/os/nova?cliente=${l.id}`} className="btn-fantasma hidden min-h-9 sm:inline-flex">
                      <FileText size={15} /> Orçamento
                    </Link>
                    {l.telefone && (
                      <a
                        href={linkWhatsapp(l.telefone, `Olá, ${l.nome.split(" ")[0]}! Aqui é da ${MARCA.nome}. `)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() =>
                          api(`/api/sis/crm/${l.id}/atividade`, { method: "POST", keepalive: true, body: JSON.stringify({ tipo: "whatsapp" }) }).catch(() => {})
                        }
                        className="btn-secundario min-h-9 px-2.5"
                        aria-label={`WhatsApp de ${l.nome}`}
                        title="Abrir WhatsApp"
                      >
                        <MessageCircle size={16} className="text-positivo" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Painel>

          <Link href="/sistema/agenda?aba=semana" className="flex items-center justify-center gap-2 text-sm text-slate-500 hover:text-tinta sm:hidden">
            <CalendarDays size={15} /> Ver a semana na agenda
          </Link>
        </>
      )}
    </div>
  );
}

function Numero({ rotulo, valor, cor = "text-tinta" }: { rotulo: string; valor: string; cor?: string }) {
  return (
    <div className="sm:px-5">
      <dt className="text-xs text-slate-500">{rotulo}</dt>
      <dd className={`valor mt-0.5 text-base font-semibold sm:text-lg ${cor}`}>{valor}</dd>
    </div>
  );
}
