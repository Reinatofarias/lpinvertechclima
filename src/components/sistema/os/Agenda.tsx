"use client";

import { useSessao } from "../sessao";
import { Cabecalho } from "../ui";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarClock, ChevronLeft, ChevronRight, MapPin, Plus } from "lucide-react";
import { dinheiro } from "@/lib/sistema/formato";
import { STATUS, type Ordem } from "@/lib/sistema/ordens";
import { Carregando, Chip, ErroApi, SemBanco, Vazio, api } from "../financeiro/comum";
import { usePessoas } from "../usePessoas";

type Aba = "dia" | "abertos" | "todos";
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function inicioDia(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
function maisDias(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
const mesmoDia = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

export default function Agenda({ abaInicial = "dia" }: { abaInicial?: Aba }) {
  const pessoas = usePessoas();
  const [aba, setAba] = useState<Aba>(abaInicial);
  const [dia, setDia] = useState(() => inicioDia(new Date()));
  const [semana, setSemana] = useState(() => inicioDia(new Date()));
  const eu = useSessao();
  // técnico abre já filtrado nos serviços dele
  const [tecnico, setTecnico] = useState(!eu.admin && eu.pessoaId ? String(eu.pessoaId) : "");
  const [status, setStatus] = useState("concluido");
  const [ordens, setOrdens] = useState<Ordem[] | null>(null);
  const [contagem, setContagem] = useState<Record<string, number>>({});
  const [erro, setErro] = useState<ErroApi | null>(null);

  // serviços do dia / em aberto / todos
  useEffect(() => {
    let ativo = true;
    const q = new URLSearchParams();
    if (aba === "dia") {
      q.set("de", dia.toISOString());
      q.set("ate", maisDias(dia, 1).toISOString());
    } else if (aba === "abertos") {
      q.set("status", "abertas");
      q.set("semData", "1");
    } else {
      q.set("status", status);
    }
    if (tecnico) q.set("tecnico", tecnico);
    api<{ ordens: Ordem[] }>(`/api/sis/ordens?${q}`)
      .then((j) => {
        if (!ativo) return;
        setOrdens(j.ordens.filter((o) => aba !== "dia" || o.status !== "cancelado"));
        setErro(null);
      })
      .catch((e) => ativo && setErro(e instanceof ErroApi ? e : new ErroApi("Erro inesperado.", 500)));
    return () => {
      ativo = false;
    };
  }, [aba, dia, tecnico, status]);

  // bolinhas da semana (quantos serviços por dia)
  useEffect(() => {
    let ativo = true;
    const q = new URLSearchParams({ de: semana.toISOString(), ate: maisDias(semana, 7).toISOString() });
    if (tecnico) q.set("tecnico", tecnico);
    api<{ ordens: Ordem[] }>(`/api/sis/ordens?${q}`)
      .then((j) => {
        if (!ativo) return;
        const c: Record<string, number> = {};
        for (const o of j.ordens) {
          if (!o.agendado_para || o.status === "cancelado") continue;
          const k = inicioDia(new Date(o.agendado_para)).toDateString();
          c[k] = (c[k] ?? 0) + 1;
        }
        setContagem(c);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [semana, tecnico]);

  const diasSemana = useMemo(() => Array.from({ length: 7 }, (_, i) => maisDias(semana, i)), [semana]);
  const hoje = inicioDia(new Date());
  const titulo = mesmoDia(dia, hoje)
    ? "Hoje"
    : mesmoDia(dia, maisDias(hoje, 1))
      ? "Amanhã"
      : dia.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="space-y-4">
      <Cabecalho
        titulo="Agenda e serviços"
        descricao="Do orçamento ao recibo assinado: tudo que está marcado, sem data ou já feito."
        acoes={
          <Link href="/sistema/os/nova" className="btn-primario">
            <Plus size={16} /> Novo orçamento
          </Link>
        }
      />

      <div className="inline-flex max-w-full gap-0.5 rounded-lg border border-linha bg-white p-0.5">
        {[
          { id: "dia" as Aba, nome: "Agenda" },
          { id: "abertos" as Aba, nome: "Sem data" },
          { id: "todos" as Aba, nome: "Histórico" },
        ].map((a) => (
          <button
            key={a.id}
            onClick={() => {
              setOrdens(null);
              setAba(a.id);
            }}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${aba === a.id ? "bg-marca-suave text-marca-tinta" : "text-slate-600"}`}
          >
            {a.nome}
          </button>
        ))}
      </div>

      {pessoas.length > 1 && (
        <div className="flex flex-wrap gap-2">
          <Chip ativo={!tecnico} onClick={() => setTecnico("")}>
            Todos os técnicos
          </Chip>
          {pessoas
            .filter((p) => p.ativo && p.tecnico !== false)
            .map((p) => (
              <Chip key={p.id} ativo={tecnico === String(p.id)} onClick={() => setTecnico(String(p.id))}>
                {p.nome}
              </Chip>
            ))}
        </div>
      )}

      {aba === "dia" && (
        <div className="cartao p-3">
          <div className="flex items-center gap-1">
            <button onClick={() => setSemana(maisDias(semana, -7))} className="p-2 text-slate-500" aria-label="Semana anterior">
              <ChevronLeft size={18} />
            </button>
            <div className="grid flex-1 grid-cols-7 gap-1">
              {diasSemana.map((d) => {
                const sel = mesmoDia(d, dia);
                const n = contagem[d.toDateString()] ?? 0;
                return (
                  <button
                    key={d.toISOString()}
                    onClick={() => setDia(d)}
                    className={`flex flex-col items-center rounded-xl py-2 text-xs ${sel ? "bg-marca text-white" : mesmoDia(d, hoje) ? "bg-marca-suave text-marca-tinta" : "text-slate-600"}`}
                  >
                    <span>{DIAS[d.getDay()]}</span>
                    <span className="text-lg font-semibold">{d.getDate()}</span>
                    <span className={`h-1.5 w-1.5 rounded-full ${n ? (sel ? "bg-white" : "bg-marca") : "bg-transparent"}`} />
                  </button>
                );
              })}
            </div>
            <button onClick={() => setSemana(maisDias(semana, 7))} className="p-2 text-slate-500" aria-label="Próxima semana">
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      )}

      {aba === "todos" && (
        <div className="flex flex-wrap gap-2">
          {(["concluido", "orcamento", "aprovado", "agendado", "em_andamento", "cancelado"] as const).map((s) => (
            <Chip key={s} ativo={status === s} onClick={() => setStatus(s)}>
              {STATUS[s].nome}
            </Chip>
          ))}
        </div>
      )}

      {aba === "dia" && <h2 className="text-lg font-semibold capitalize text-tinta">{titulo}</h2>}

      {erro ? (
        erro.codigo === "SEM_BANCO" ? <SemBanco /> : <div className="cartao p-6 text-sm text-negativo">{erro.message}</div>
      ) : !ordens ? (
        <Carregando />
      ) : ordens.length === 0 ? (
        <div className="cartao">
          <Vazio
            texto={
              aba === "dia" ? "Nenhum serviço marcado para este dia." : aba === "abertos" ? "Nenhum orçamento ou serviço sem data." : "Nada por aqui."
            }
          />
        </div>
      ) : (
        <ul className="space-y-2.5">
          {ordens.map((o) => (
            <li key={o.id}>
              <Link href={`/sistema/os/${o.id}`} className="cartao flex gap-3 p-4 active:scale-[0.99]">
                <div className="w-14 shrink-0 text-center">
                  {o.agendado_para ? (
                    <>
                      <p className="text-lg font-semibold text-tinta">{hora(o.agendado_para)}</p>
                      {aba !== "dia" && (
                        <p className="text-[11px] text-slate-500">{new Date(o.agendado_para).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}</p>
                      )}
                    </>
                  ) : (
                    <CalendarClock size={22} className="mx-auto mt-1 text-slate-300" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-semibold text-tinta">{o.cliente_nome}</p>
                    <span className={`shrink-0 selo ${STATUS[o.status].cor}`}>{STATUS[o.status].nome}</span>
                  </div>
                  <p className="text-sm text-slate-600">
                    {o.tipo_servico} · {dinheiro(o.valor_total)}
                  </p>
                  <p className="flex items-center gap-1 truncate text-xs text-slate-500">
                    {o.cliente_bairro && <MapPin size={12} className="shrink-0" />}
                    {[
                      o.cliente_bairro,
                      o.tecnico_nome,
                      o.status === "concluido" && !o.pago ? "a receber" : null,
                      o.status === "concluido" && o.pago && !o.recibo_assinado_em ? "sem assinatura" : null,
                      o.recibo_assinado_em ? "assinado" : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
