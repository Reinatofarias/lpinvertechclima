"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, Loader2, Pencil } from "lucide-react";
import { dataBR, dinheiro } from "@/lib/sistema/formato";
import type { AcertoTecnico } from "@/lib/sistema/acertos";
import { Modal, Vazio, api } from "../financeiro/comum";
import Acerto from "./Acerto";

export interface TecnicoResultado {
  /** null = serviços sem técnico */
  id: number | null;
  nome: string;
  /** % cadastrado hoje em Equipe */
  comissao_pct: number | null;
  qtd: number;
  total: number;
  comissao: number;
}

export interface ServicoResultado {
  id: number;
  tipo: string;
  cliente: string;
  data: string;
  valor: number;
  material: number;
  comissao: number;
  tecnicos: string | null;
  comissoes: Array<{ id: number; pct: number; comissao: number }>;
}

const porcento = (n: number) => `${String(n).replace(".", ",")}%`;
const contagem = (n: number) => `${n} serviço${n === 1 ? "" : "s"}`;

/** Quanto cada técnico ganhou de comissão no período e em quais serviços. */
export default function ComissaoTecnicos({
  tecnicos,
  servicos,
  faturado,
  onMudou,
}: {
  tecnicos: TecnicoResultado[];
  servicos: ServicoResultado[];
  faturado: number;
  onMudou: () => void;
}) {
  const [aberto, setAberto] = useState<number | null>(null);
  const [editando, setEditando] = useState<TecnicoResultado | null>(null);
  const [acertos, setAcertos] = useState<AcertoTecnico[]>([]);
  const [erroAcertos, setErroAcertos] = useState(false);

  // a cada mudança nos resultados (período, porcentagem) a conta é lida de novo
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    let ativo = true;
    api<{ acertos: AcertoTecnico[] }>("/api/sis/acertos")
      .then((j) => {
        if (!ativo) return;
        setAcertos(j.acertos);
        setErroAcertos(false);
      })
      .catch(() => ativo && setErroAcertos(true));
    return () => {
      ativo = false;
    };
  }, [tecnicos, versao]);

  // administrativo e outros cargos: salário e/ou % sobre todos os serviços
  const outros = acertos.filter((a) => !a.tecnico && !tecnicos.some((t) => t.id === a.id));
  // técnico que não teve serviço no período mas tem conta aberta continua aparecendo
  const com = [
    ...tecnicos.filter((t) => t.id !== null),
    ...acertos
      .filter((a) => a.tecnico && (a.salario > 0 || Math.abs(a.falta) >= 0.01) && !tecnicos.some((t) => t.id === a.id))
      .map((a) => ({ id: a.id, nome: a.nome, comissao_pct: a.comissao_pct, qtd: 0, total: 0, comissao: 0 })),
  ];
  const sem = tecnicos.find((t) => t.id === null);
  const doTecnico = (id: number | null) => servicos.filter((s) => (id === null ? !s.comissoes.length : s.comissoes.some((c) => c.id === id)));

  return (
    <div className="cartao p-4 sm:p-5">
      <h2 className="text-[15px] font-semibold">Equipe: comissão e salário</h2>
      <p className="text-xs text-slate-500">
        Técnicos: porcentagem de cada um sobre o valor cheio do serviço. Quando dois vão juntos, o mesmo serviço conta para os dois, por isso a soma dos valores passa do
        faturado ({dinheiro(faturado)}).
      </p>

      {erroAcertos && <p className="mt-2 text-sm text-negativo">Não foi possível carregar os vales e pagamentos. Atualize a página.</p>}
      {!com.length && !sem && <Vazio texto="Nada no período." />}

      <ul className="mt-3 space-y-3">
        {[...com, ...(sem ? [sem] : [])].map((t) => {
          const chave = t.id ?? 0;
          const lista = aberto === chave ? doTecnico(t.id) : [];
          const acerto = acertos.find((a) => a.id === t.id);
          return (
            <li key={chave} className={`rounded-lg border ${t.id === null ? "border-amber-200 bg-amber-50/50" : "border-linha"}`}>
              <div className="flex items-start justify-between gap-4 p-4">
                <div>
                  <p className="font-semibold text-tinta">{t.nome}</p>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {contagem(t.qtd)} · {dinheiro(t.total)}
                  </p>
                  {t.id === null ? (
                    <p className="mt-1 text-xs text-alerta">Ninguém ganha comissão nestes. Abra o serviço para escolher o técnico.</p>
                  ) : (
                    <button onClick={() => setEditando(t)} className="mt-1 inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-marca">
                      <Pencil size={13} /> Comissão de {porcento(t.comissao_pct ?? 0)}
                    </button>
                  )}
                </div>
                {t.id !== null && (
                  <div className="shrink-0 text-right">
                    <p className="text-xs text-slate-500">Comissão no período</p>
                    <p className="valor text-2xl font-semibold text-tinta">{dinheiro(t.comissao)}</p>
                  </div>
                )}
              </div>
              {acerto && <Acerto acerto={acerto} onMudou={() => setVersao((v) => v + 1)} />}
              {t.qtd > 0 && <button
                onClick={() => setAberto(aberto === chave ? null : chave)}
                aria-expanded={aberto === chave}
                className="flex min-h-11 w-full items-center justify-between border-t border-linha px-4 text-sm font-medium text-slate-600"
              >
                {aberto === chave ? "Esconder os serviços" : "Ver os serviços"}
                <ChevronDown size={16} className={`transition-transform ${aberto === chave ? "rotate-180" : ""}`} />
              </button>}
              {aberto === chave && (
                <ul className="divide-y divide-slate-100 border-t border-linha bg-white px-4 text-sm">
                  {lista.map((s) => {
                    const c = s.comissoes.find((x) => x.id === t.id);
                    return (
                      <li key={s.id} className="flex items-center justify-between gap-4 py-2.5">
                        <div className="min-w-0">
                          <Link href={`/sistema/os/${s.id}`} className="link">
                            {s.tipo} · {s.cliente}
                          </Link>
                          <p className="text-xs text-slate-500">
                            {dataBR(s.data)} · nº {s.id}
                            {s.comissoes.length > 1 && ` · ${s.tecnicos}`}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="valor font-medium text-tinta">{dinheiro(c ? c.comissao : s.valor)}</p>
                          {c && (
                            <p className="text-xs text-slate-500">
                              {porcento(c.pct)} de {dinheiro(s.valor)}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
        {outros.map((a) => (
          <li key={`o${a.id}`} className="rounded-lg border border-linha">
            <div className="p-4">
              <p className="font-semibold text-tinta">{a.nome}</p>
              <p className="mt-0.5 text-sm text-slate-500">{a.cargo ?? "Sem cargo"}</p>
              <Link href="/sistema/equipe?aba=equipe" className="mt-1 inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-marca">
                <Pencil size={13} />
                {[a.salario > 0 && `Salário de ${dinheiro(a.salario)}`, a.comissao_geral_pct > 0 && `${porcento(a.comissao_geral_pct)} de todos os serviços`]
                  .filter(Boolean)
                  .join(" + ") || "Definir salário ou comissão"}
              </Link>
            </div>
            <Acerto acerto={a} onMudou={() => setVersao((v) => v + 1)} />
          </li>
        ))}
      </ul>

      {editando && (
        <ModalPorcentagem
          tecnico={editando}
          onFechar={() => setEditando(null)}
          onSalvo={() => {
            setEditando(null);
            onMudou();
          }}
        />
      )}
    </div>
  );
}

function ModalPorcentagem({ tecnico, onFechar, onSalvo }: { tecnico: TecnicoResultado; onFechar: () => void; onSalvo: () => void }) {
  const [pct, setPct] = useState(String(tecnico.comissao_pct ?? 0).replace(".", ","));
  const [refazer, setRefazer] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(pct.trim().replace(",", "."));
    if (!pct.trim() || !(n >= 0 && n <= 100)) return setErro("Digite uma porcentagem de 0 a 100.");
    setErro("");
    setSalvando(true);
    try {
      await api("/api/sis/equipe", { method: "PATCH", body: JSON.stringify({ id: tecnico.id, comissao_pct: n, refazer }) });
      onSalvo();
    } catch (x) {
      setErro(x instanceof Error ? x.message : "Erro ao salvar.");
      setSalvando(false);
    }
  }

  return (
    <Modal titulo={`Comissão: ${tecnico.nome}`} onFechar={onFechar} largura="max-w-md">
      <form onSubmit={salvar} className="space-y-4">
        <label className="block">
          <span className="rotulo">Porcentagem sobre o valor do serviço</span>
          <span className="flex items-center gap-2">
            <input className="campo w-24 text-center" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} autoFocus />%
          </span>
        </label>
        <fieldset className="space-y-2 text-sm">
          <legend className="rotulo">Vale para</legend>
          <label className="flex min-h-9 items-center gap-2">
            <input type="radio" name="vale" checked={!refazer} onChange={() => setRefazer(false)} /> Só os serviços concluídos daqui para frente
          </label>
          <label className="flex min-h-9 items-center gap-2">
            <input type="radio" name="vale" checked={refazer} onChange={() => setRefazer(true)} /> Todos, inclusive os já concluídos
          </label>
        </fieldset>
        {refazer && <p className="text-xs text-alerta">Refaz a comissão de todos os serviços já concluídos de {tecnico.nome}, de qualquer mês.</p>}
        {erro && <p className="text-sm text-negativo">{erro}</p>}
        <button disabled={salvando} className="btn-primario min-h-12 w-full">
          {salvando && <Loader2 size={16} className="animate-spin" />} Salvar
        </button>
      </form>
    </Modal>
  );
}
