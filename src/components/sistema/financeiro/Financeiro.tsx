"use client";

import { useCallback, useEffect, useState } from "react";
import { BarChart3, FileText, LayoutDashboard, ListChecks, PiggyBank, Plus, PlusCircle, Settings } from "lucide-react";
import { Carregando, ErroApi, SemBanco, api, type Cadastros } from "./comum";
import VisaoGeral from "./VisaoGeral";
import Lancamentos from "./Lancamentos";
import Relatorios from "./Relatorios";
import Configuracoes from "./Configuracoes";
import FormLancamento from "./FormLancamento";
import Lancar from "./Lancar";
import Caixinhas from "./Caixinhas";

export type Aba = "visao" | "lancar" | "lancamentos" | "caixinhas" | "relatorios" | "config";
const ABAS: Array<{ id: Aba; nome: string; icone: typeof BarChart3 }> = [
  { id: "visao", nome: "Visão geral", icone: LayoutDashboard },
  { id: "lancar", nome: "Lançar", icone: PlusCircle },
  { id: "lancamentos", nome: "Lançamentos", icone: ListChecks },
  { id: "caixinhas", nome: "Caixinhas", icone: PiggyBank },
  { id: "relatorios", nome: "Relatórios", icone: FileText },
  { id: "config", nome: "Cadastros", icone: Settings },
];

export default function Financeiro({
  abaInicial = "visao",
  tipoInicial,
}: {
  abaInicial?: Aba;
  tipoInicial?: "receita" | "despesa";
}) {
  const [aba, setAba] = useState<Aba>(abaInicial);
  const [cadastros, setCadastros] = useState<Cadastros | null>(null);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [novo, setNovo] = useState<null | "receita" | "despesa">(null);
  const [versao, setVersao] = useState(0); // muda quando algo é salvo, para recarregar as telas

  const [rodadaCad, setRodadaCad] = useState(0);
  const carregarCadastros = useCallback(() => setRodadaCad((r) => r + 1), []);

  useEffect(() => {
    let ativo = true;
    api<Cadastros>("/api/fin/cadastros")
      .then((c) => {
        if (!ativo) return;
        setCadastros(c);
        setErro(null);
      })
      .catch((e) => {
        if (ativo) setErro(e instanceof ErroApi ? e : new ErroApi("Erro inesperado.", 500));
      });
    return () => {
      ativo = false;
    };
  }, [rodadaCad]);

  const irPara = (a: Aba) => {
    setAba(a);
    window.scrollTo({ top: 0 });
  };

  const salvo = () => {
    setNovo(null);
    setVersao((v) => v + 1);
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-5 lg:mb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2B7DE9]">Invertech Palmas</p>
          <h1 className="font-outfit text-2xl sm:text-3xl font-bold text-slate-900">
            Financeiro
          </h1>
          <p className="text-sm text-slate-500">
            {aba === "lancar"
              ? "Entrada ou saída da empresa ou pessoal."
              : aba === "caixinhas"
                ? "Quanto dinheiro fica guardado, por objetivo."
                : "Empresa e gastos pessoais em um só lugar."}
          </p>
        </div>
        {cadastros && (
          <div className="hidden gap-2 lg:flex">
            <button onClick={() => setNovo("receita")} className="btn border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100">
              <Plus size={16} /> Entrada
            </button>
            <button onClick={() => setNovo("despesa")} className="btn-primario">
              <Plus size={16} /> Saída
            </button>
          </div>
        )}
      </div>

      <div className="-mx-4 mb-5 flex gap-1 overflow-x-auto border-b border-slate-200 px-4 sm:mx-0 sm:px-0 lg:mb-6">
        {ABAS.map((a) => (
          <button
            key={a.id}
            onClick={() => irPara(a.id)}
            className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 sm:px-4 text-sm font-semibold transition ${
              aba === a.id ? "border-[#2B7DE9] text-[#0C2D6B]" : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <a.icone size={16} />
            {a.nome}
          </button>
        ))}
      </div>

      {erro ? (
        erro.codigo === "SEM_BANCO" ? (
          <SemBanco />
        ) : (
          <div className="cartao p-6 text-sm text-red-700">
            {erro.message}{" "}
            <button onClick={carregarCadastros} className="ml-2 underline">
              Tentar de novo
            </button>
          </div>
        )
      ) : !cadastros ? (
        <Carregando />
      ) : (
        <>
          {aba === "visao" && (
            <VisaoGeral cadastros={cadastros} versao={versao} onAlterado={salvo} onIrCaixinhas={() => irPara("caixinhas")} />
          )}
          {aba === "caixinhas" && <Caixinhas cadastros={cadastros} versao={versao} onAlterado={salvo} />}
          {aba === "lancar" && (
            <Lancar cadastros={cadastros} versao={versao} onAlterado={salvo} onVerMes={() => irPara("lancamentos")} tipoInicial={tipoInicial} />
          )}
          {aba === "lancamentos" && <Lancamentos cadastros={cadastros} versao={versao} onAlterado={salvo} />}
          {aba === "relatorios" && <Relatorios cadastros={cadastros} versao={versao} />}
          {aba === "config" && <Configuracoes cadastros={cadastros} onAlterado={carregarCadastros} />}
        </>
      )}

      {novo && cadastros && (
        <FormLancamento cadastros={cadastros} tipoInicial={novo} onFechar={() => setNovo(null)} onSalvo={salvo} />
      )}
    </div>
  );
}
