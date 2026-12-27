"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarClock, MessageCircle, Plus, Search, UserRound } from "lucide-react";
import { ETAPAS, MOTIVOS_PERDA, type Etapa } from "@/lib/sistema/crm";
import type { SituacaoFollowup } from "@/lib/sistema/followup";
import { linkWhatsapp } from "@/lib/sistema/clientes";
import { dinheiro } from "@/lib/sistema/formato";
import { MARCA } from "@/lib/sistema/marca";
import { Carregando, ErroApi, Modal, SemBanco, api } from "../financeiro/comum";
import { Cabecalho, Painel, VerTudo } from "../ui";
import DetalheLead from "./DetalheLead";

export interface LeadCard {
  id: number;
  nome: string;
  telefone: string | null;
  bairro: string | null;
  origem: string | null;
  campanha: string | null;
  pagina: string | null;
  etapa: Etapa;
  etapa_em: string | null;
  motivo_perda: string | null;
  responsavel_id: number | null;
  responsavel: string | null;
  proximo_contato: string | null;
  primeiro_contato_em: string | null;
  ultimo_contato_em: string | null;
  criado_em: string;
  /** Já era cliente ou tinha sido descartado e chamou de novo. */
  voltou: boolean;
  contatos: number;
  valor: number | null;
  /** Situação do follow-up do orçamento em aberto. */
  followup: SituacaoFollowup | null;
}

interface Dados {
  dias: number;
  leads: LeadCard[];
  numeros: {
    entraram: number;
    sem_contato: number;
    sem_contato_24h: number;
    qualificados: number;
    desqualificados: number;
    fechados: number;
    horas_primeiro_contato: number | null;
  };
  motivos: Array<{ motivo: string; qtd: number }>;
  porResponsavel: Array<{ nome: string; leads: number; atendidos: number; qualificados: number; desqualificados: number; fechados: number; horas_resposta: number | null }>;
  porOrigem: Array<{ nome: string; leads: number; qualificados: number; fechados: number }>;
  followup: { feitos: number; hoje: number; atrasados: number; fechados: number; encerrados: number };
  pessoas: Array<{ id: number; nome: string }>;
}

const PERIODOS = [
  { d: 7, n: "7 dias" },
  { d: 30, n: "30 dias" },
  { d: 90, n: "90 dias" },
];

export function tempo(iso: string | null) {
  if (!iso) return "";
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h} h`;
  return `${Math.round(h / 24)} dias`;
}

export function horas(h: number | null) {
  if (h === null || h === undefined) return "—";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${h.toFixed(h < 10 ? 1 : 0).replace(".", ",")} h`;
  return `${Math.round(h / 24)} dias`;
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const hojeISO = () => new Date().toLocaleDateString("sv-SE");

export default function Funil() {
  const [dias, setDias] = useState(30);
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [rodada, setRodada] = useState(0);
  const [aberto, setAberto] = useState<number | null>(null);
  const [busca, setBusca] = useState("");
  const [resp, setResp] = useState<string>("todos");
  const [arrastando, setArrastando] = useState<number | null>(null);
  const [sobre, setSobre] = useState<Etapa | null>(null);
  const [desqualificar, setDesqualificar] = useState<LeadCard | null>(null);
  const [agora, setAgora] = useState(0);

  const recarregar = useCallback(() => setRodada((r) => r + 1), []);

  useEffect(() => {
    api<Dados>(`/api/sis/crm?dias=${dias}`)
      .then((d) => {
        setDados(d);
        setAgora(Date.now());
        setErro(null);
      })
      .catch((e) => setErro(e instanceof ErroApi ? e : new ErroApi("Erro inesperado.", 500)));
  }, [dias, rodada]);

  const filtrados = useMemo(() => {
    if (!dados) return [];
    const t = busca.trim().toLowerCase();
    const dig = t.replace(/\D/g, "");
    return dados.leads.filter(
      (l) =>
        (resp === "todos" || (resp === "nenhum" ? !l.responsavel_id : String(l.responsavel_id) === resp)) &&
        (!t || l.nome.toLowerCase().includes(t) || (dig.length >= 3 && (l.telefone ?? "").replace(/\D/g, "").includes(dig))),
    );
  }, [dados, busca, resp]);

  async function mover(l: LeadCard, para: Etapa, motivo?: string) {
    if (l.etapa === para) return;
    if (para === "desqualificado" && !motivo) {
      setDesqualificar(l);
      return;
    }
    // atualiza na tela na hora, confirma no servidor
    setDados((d) => d && { ...d, leads: d.leads.map((x) => (x.id === l.id ? { ...x, etapa: para, etapa_em: new Date().toISOString(), motivo_perda: motivo ?? null } : x)) });
    try {
      await api(`/api/sis/crm/${l.id}`, { method: "PATCH", body: JSON.stringify({ etapa: para, motivo }) });
    } finally {
      recarregar();
    }
  }

  if (erro) return erro.codigo === "SEM_BANCO" ? <SemBanco /> : <div className="cartao p-6 text-sm text-negativo">{erro.message}</div>;

  const n = dados?.numeros;
  const hoje = hojeISO();

  return (
    <div className="space-y-5">
      <Cabecalho
        titulo="Funil de leads"
        descricao="Cada contato do site entra em Novos. Arraste o cartão (ou toque nele) para mudar de etapa."
        acoes={
          <>
            <div className="inline-flex gap-0.5 rounded-lg border border-linha bg-white p-0.5" role="radiogroup" aria-label="Período">
              {PERIODOS.map((p) => (
                <button
                  key={p.d}
                  role="radio"
                  aria-checked={dias === p.d}
                  onClick={() => setDias(p.d)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium ${dias === p.d ? "bg-marca-suave text-marca-tinta" : "text-slate-600 hover:text-tinta"}`}
                >
                  {p.n}
                </button>
              ))}
            </div>
            <Link href="/sistema/clientes?novo=1&status=lead" className="btn-primario">
              <Plus size={16} /> Novo lead
            </Link>
          </>
        }
      />

      {!dados || !n ? (
        <Carregando />
      ) : (
        <>
          {/* Números do período */}
          <div className="cartao grid grid-cols-2 gap-y-4 py-4 sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-linha">
            <Numero rotulo={`Entraram em ${dias} dias`} valor={String(n.entraram)} />
            <Numero
              rotulo="Sem contato"
              valor={String(n.sem_contato)}
              detalhe={n.sem_contato_24h ? `${n.sem_contato_24h} há mais de 24 h` : "nenhum atrasado"}
              tom={n.sem_contato_24h ? "negativo" : undefined}
            />
            <Numero rotulo="1º contato (mediana)" valor={horas(n.horas_primeiro_contato)} detalhe="da chegada até falar" />
            <Numero rotulo="Qualificados" valor={String(n.qualificados)} detalhe={`${pct(n.qualificados, n.qualificados + n.desqualificados)} dos avaliados`} />
            <Numero rotulo="Desqualificados" valor={String(n.desqualificados)} detalhe={pct(n.desqualificados, n.entraram) + " dos que entraram"} />
            <Numero rotulo="Fechados" valor={String(n.fechados)} detalhe={pct(n.fechados, n.entraram) + " dos que entraram"} tom="positivo" />
          </div>

          {/* Filtros */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
              <input className="campo pl-9" placeholder="Buscar lead por nome ou telefone" value={busca} onChange={(e) => setBusca(e.target.value)} />
            </div>
            <select className="campo sm:w-56" value={resp} onChange={(e) => setResp(e.target.value)} aria-label="Responsável">
              <option value="todos">Todos os responsáveis</option>
              <option value="nenhum">Sem responsável</option>
              {dados.pessoas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </div>

          {/* Quadro */}
          <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0" tabIndex={0} aria-label="Quadro do funil">
            <div className="flex snap-x snap-mandatory gap-3 lg:snap-none">
              {ETAPAS.map((e) => {
                const cards = filtrados.filter((l) => l.etapa === e.id);
                const total = cards.reduce((a, l) => a + (l.valor ?? 0), 0);
                return (
                  <section
                    key={e.id}
                    aria-label={e.nome}
                    onDragOver={(ev) => {
                      if (arrastando === null) return;
                      ev.preventDefault();
                      setSobre(e.id);
                    }}
                    onDragLeave={() => setSobre((s) => (s === e.id ? null : s))}
                    onDrop={(ev) => {
                      ev.preventDefault();
                      const l = dados.leads.find((x) => x.id === arrastando);
                      setArrastando(null);
                      setSobre(null);
                      if (l) mover(l, e.id);
                    }}
                    className={`flex w-[82vw] shrink-0 snap-start flex-col rounded-xl border bg-white/60 sm:w-64 ${
                      sobre === e.id ? "border-marca bg-marca-suave/60" : "border-linha"
                    }`}
                  >
                    <header className="border-b border-linha px-3 pt-3 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: e.cor }} aria-hidden />
                        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{e.nome}</h2>
                        <span className="valor rounded-md bg-slate-100 px-1.5 text-xs font-medium text-slate-600">{cards.length}</span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500" title={e.ajuda}>
                        {total > 0 ? dinheiro(total) : e.ajuda}
                      </p>
                    </header>
                    <div className="flex max-h-[62vh] min-h-28 flex-col gap-2 overflow-y-auto p-2">
                      {cards.length === 0 && <p className="px-2 py-6 text-center text-xs text-slate-400">Nenhum lead aqui</p>}
                      {cards.map((l) => (
                        <Cartao
                          key={l.id}
                          l={l}
                          hoje={hoje}
                          agora={agora}
                          onAbrir={() => setAberto(l.id)}
                          onArrastar={() => setArrastando(l.id)}
                          onSoltar={() => {
                            setArrastando(null);
                            setSobre(null);
                          }}
                        />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Fechados e desqualificados mostram só os dos últimos {dias} dias. A etapa muda sozinha com a agenda: orçamento criado, serviço aprovado, agendado, iniciado, concluído ou cancelado.
          </p>

          {/* Cadência dos orçamentos */}
          <Painel
            titulo="Follow-up dos orçamentos"
            descricao={`Contatos feitos nos últimos ${dias} dias e o que falta agora`}
            acao={<VerTudo href="/sistema/agenda?aba=orcamentos">Orçamentos</VerTudo>}
            semPadding
          >
            <div className="grid grid-cols-2 gap-y-4 py-4 sm:grid-cols-4 sm:divide-x sm:divide-linha">
              <Numero
                rotulo="Para falar agora"
                valor={String(dados.followup.hoje)}
                detalhe={dados.followup.atrasados ? `${dados.followup.atrasados} de dias anteriores` : "nenhum atrasado"}
                tom={dados.followup.atrasados ? "negativo" : undefined}
              />
              <Numero rotulo="Contatos feitos" valor={String(dados.followup.feitos)} />
              <Numero rotulo="Fecharam depois do follow-up" valor={String(dados.followup.fechados)} tom="positivo" />
              <Numero rotulo="Encerrados com motivo" valor={String(dados.followup.encerrados)} />
            </div>
          </Painel>

          {/* Como está o atendimento */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Painel titulo="Quem está atendendo" descricao={`Leads que entraram nos últimos ${dias} dias`} semPadding>
              {dados.porResponsavel.length === 0 ? (
                <p className="px-5 py-6 text-sm text-slate-500">Nenhum lead no período.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead>
                      <tr className="border-b border-linha text-left text-xs text-slate-500">
                        <th className="px-5 py-2.5 font-medium">Responsável</th>
                        <th className="px-2 py-2.5 text-right font-medium">Leads</th>
                        <th className="px-2 py-2.5 text-right font-medium">Atendidos</th>
                        <th className="px-2 py-2.5 text-right font-medium">Qualif.</th>
                        <th className="px-2 py-2.5 text-right font-medium">Desqualif.</th>
                        <th className="px-2 py-2.5 text-right font-medium">Fechados</th>
                        <th className="px-5 py-2.5 text-right font-medium">1º contato</th>
                      </tr>
                    </thead>
                    <tbody className="valor">
                      {dados.porResponsavel.map((r) => (
                        <tr key={r.nome} className="border-b border-linha last:border-0">
                          <td className="px-5 py-2.5 font-medium text-tinta">{r.nome}</td>
                          <td className="px-2 py-2.5 text-right">{r.leads}</td>
                          <td className={`px-2 py-2.5 text-right ${r.atendidos < r.leads ? "text-alerta" : ""}`}>{r.atendidos}</td>
                          <td className="px-2 py-2.5 text-right">{r.qualificados}</td>
                          <td className="px-2 py-2.5 text-right">{r.desqualificados}</td>
                          <td className="px-2 py-2.5 text-right text-positivo">{r.fechados}</td>
                          <td className="px-5 py-2.5 text-right">{horas(r.horas_resposta)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Painel>

            <Painel titulo="Por que foram desqualificados" descricao={`Últimos ${dias} dias`}>
              {dados.motivos.length === 0 ? (
                <p className="text-sm text-slate-500">Nenhum lead desqualificado no período.</p>
              ) : (
                <ul className="space-y-3">
                  {dados.motivos.map((m) => {
                    const max = dados.motivos[0].qtd;
                    return (
                      <li key={m.motivo}>
                        <div className="flex justify-between text-sm">
                          <span className="text-tinta">{m.motivo}</span>
                          <span className="valor text-slate-500">{m.qtd}</span>
                        </div>
                        <div className="mt-1 h-2 rounded-full bg-slate-100">
                          <div className="h-2 rounded-full bg-[#c8402f]" style={{ width: `${(m.qtd / max) * 100}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Painel>

            <Painel titulo="De onde vêm" descricao="Origem dos leads e quantos fecham" semPadding className="lg:col-span-2">
              {dados.porOrigem.length === 0 ? (
                <p className="px-5 py-6 text-sm text-slate-500">Nenhum lead no período.</p>
              ) : (
                <ul>
                  {dados.porOrigem.map((o) => (
                    <li key={o.nome} className="linha-lista text-sm">
                      <span className="min-w-0 flex-1 truncate font-medium text-tinta">{o.nome}</span>
                      <span className="valor w-24 text-right text-slate-600">{o.leads} leads</span>
                      <span className="valor w-28 text-right text-slate-600">{o.qualificados} qualif.</span>
                      <span className="valor w-32 text-right text-positivo">
                        {o.fechados} fechados · {pct(o.fechados, o.leads)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Painel>
          </div>
        </>
      )}

      {aberto !== null && dados && (
        <DetalheLead
          id={aberto}
          pessoas={dados.pessoas}
          onFechar={() => setAberto(null)}
          onMudou={recarregar}
          onDesqualificar={(l) => setDesqualificar(l as unknown as LeadCard)}
        />
      )}

      {desqualificar && (
        <ModalDesqualificar
          lead={desqualificar}
          onFechar={() => setDesqualificar(null)}
          onConfirmar={async (motivo) => {
            const l = desqualificar;
            setDesqualificar(null);
            await mover(l, "desqualificado", motivo);
          }}
        />
      )}
    </div>
  );
}

function Numero({ rotulo, valor, detalhe, tom }: { rotulo: string; valor: string; detalhe?: string; tom?: "positivo" | "negativo" }) {
  return (
    <div className="px-4 lg:px-5">
      <p className="text-xs text-slate-500">{rotulo}</p>
      <p className={`valor mt-0.5 text-xl font-semibold ${tom === "negativo" ? "text-negativo" : tom === "positivo" ? "text-positivo" : "text-tinta"}`}>{valor}</p>
      {detalhe && <p className={`text-xs ${tom === "negativo" ? "text-negativo" : "text-slate-500"}`}>{detalhe}</p>}
    </div>
  );
}

function Cartao({ l, hoje, agora, onAbrir, onArrastar, onSoltar }: { l: LeadCard; hoje: string; agora: number; onAbrir: () => void; onArrastar: () => void; onSoltar: () => void }) {
  const semContatoAtrasado = l.etapa === "novo" && agora - new Date(l.criado_em).getTime() > 24 * 3600 * 1000;
  const retornoVencido = l.proximo_contato && l.proximo_contato <= hoje && !["ganho", "desqualificado"].includes(l.etapa);
  const fim = l.etapa === "ganho" || l.etapa === "desqualificado";
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        onArrastar();
      }}
      onDragEnd={onSoltar}
      className="group cursor-grab rounded-lg border border-linha bg-white p-3 hover:border-slate-300 active:cursor-grabbing"
    >
      <button onClick={onAbrir} className="block w-full text-left">
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0 text-sm leading-snug font-medium break-words text-tinta">{l.nome}</span>
          <span className="shrink-0 text-xs text-slate-400" title="Tempo nesta etapa">
            {tempo(l.etapa_em ?? l.criado_em)}
          </span>
        </span>
        <span className="mt-0.5 block truncate text-xs text-slate-500">
          {[l.origem, l.campanha, l.bairro].filter(Boolean).join(" · ") || "Origem não informada"}
        </span>
        {l.voltou && !fim && <span className="selo selo-marca mt-2">Chamou de novo</span>}
        {l.etapa === "desqualificado" && l.motivo_perda && <span className="selo selo-negativo mt-2">{l.motivo_perda}</span>}
        {l.valor !== null && l.valor > 0 && !fim && <span className="valor mt-2 block text-sm font-medium text-tinta">{dinheiro(l.valor)}</span>}
        {(l.followup === "falar" || l.followup === "decidir") && !fim && !retornoVencido && (
          <span className="mt-2 flex items-center gap-1 text-xs font-medium text-negativo">
            <AlertTriangle size={12} /> {l.followup === "falar" ? "Follow-up para hoje" : "Sem resposta: decidir"}
          </span>
        )}
        {(semContatoAtrasado || retornoVencido) && (
          <span className="mt-2 flex items-center gap-1 text-xs font-medium text-negativo">
            <AlertTriangle size={12} /> {semContatoAtrasado ? `Sem contato há ${tempo(l.criado_em)}` : "Retorno marcado para hoje ou antes"}
          </span>
        )}
        {!semContatoAtrasado && !retornoVencido && l.proximo_contato && !fim && (
          <span className="mt-2 flex items-center gap-1 text-xs text-slate-500">
            <CalendarClock size={12} /> Retorno {new Date(l.proximo_contato + "T12:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
          </span>
        )}
      </button>
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-linha pt-2">
        <span className="flex min-w-0 items-center gap-1 text-xs text-slate-500">
          <UserRound size={12} className="shrink-0" />
          <span className="truncate">{l.responsavel ?? "Sem responsável"}</span>
        </span>
        {l.telefone && !fim && (
          <a
            href={linkWhatsapp(l.telefone, `Olá, ${l.nome.split(" ")[0]}! Aqui é da ${MARCA.nome}. `)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => api(`/api/sis/crm/${l.id}/atividade`, { method: "POST", body: JSON.stringify({ tipo: "whatsapp" }) }).catch(() => {})}
            className="flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-positivo hover:bg-emerald-50"
            title="Abrir WhatsApp e registrar o contato"
          >
            <MessageCircle size={14} /> WhatsApp
          </a>
        )}
      </div>
    </div>
  );
}

export function ModalDesqualificar({ lead, onFechar, onConfirmar }: { lead: { nome: string }; onFechar: () => void; onConfirmar: (motivo: string) => void }) {
  const [motivo, setMotivo] = useState("");
  const [outro, setOutro] = useState("");
  const final = motivo === "Outro" ? outro.trim() : motivo;
  return (
    <Modal titulo={`Desqualificar ${lead.nome}`} onFechar={onFechar} largura="max-w-md">
      <p className="mb-3 text-sm text-slate-600">Por que esse lead não vai virar serviço? Isso entra no relatório de motivos.</p>
      <div className="flex flex-wrap gap-2">
        {MOTIVOS_PERDA.map((m) => (
          <button key={m} type="button" onClick={() => setMotivo(m)} className={`chip ${motivo === m ? "chip-ativo" : ""}`} aria-pressed={motivo === m}>
            {m}
          </button>
        ))}
      </div>
      {motivo === "Outro" && <input className="campo mt-3" placeholder="Escreva o motivo" value={outro} onChange={(e) => setOutro(e.target.value)} autoFocus />}
      <button disabled={!final} onClick={() => onConfirmar(final)} className="btn-perigo mt-5 w-full">
        Desqualificar lead
      </button>
    </Modal>
  );
}
