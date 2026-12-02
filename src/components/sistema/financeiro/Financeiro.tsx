"use client";

import { useCallback, useEffect, useState } from "react";
import { BarChart3, ChevronRight, FileText, Grid2x2, Home, LayoutDashboard, ListChecks, PiggyBank, Plus, PlusCircle, Settings } from "lucide-react";
import { Carregando, ErroApi, SemBanco, api, type Cadastros } from "./comum";
import VisaoGeral from "./VisaoGeral";
import Lancamentos from "./Lancamentos";
import Relatorios from "./Relatorios";
import Configuracoes from "./Configuracoes";
import FormLancamento from "./FormLancamento";
import Lancar from "./Lancar";
import Caixinhas from "./Caixinhas";
import InstalarApp from "../InstalarApp";

type Aba = "visao" | "lancar" | "lancamentos" | "caixinhas" | "relatorios" | "config" | "mais";
const ABAS: Array<{ id: Aba; nome: string; icone: typeof BarChart3 }> = [
  { id: "visao", nome: "Visão geral", icone: LayoutDashboard },
  { id: "lancar", nome: "Lançar", icone: PlusCircle },
  { id: "lancamentos", nome: "Lançamentos", icone: ListChecks },
  { id: "caixinhas", nome: "Caixinhas", icone: PiggyBank },
  { id: "relatorios", nome: "Relatórios", icone: FileText },
  { id: "config", nome: "Cadastros", icone: Settings },
];

export default function Financeiro() {
  const [aba, setAba] = useState<Aba>("visao");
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

  const BARRA: Array<{ id: Aba; nome: string; icone: typeof BarChart3; tambem?: Aba[] }> = [
    { id: "visao", nome: "Início", icone: Home },
    { id: "lancamentos", nome: "Lançamentos", icone: ListChecks },
    { id: "lancar", nome: "Lançar", icone: PlusCircle },
    { id: "caixinhas", nome: "Caixinhas", icone: PiggyBank },
    { id: "mais", nome: "Mais", icone: Grid2x2, tambem: ["relatorios", "config"] },
  ];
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
            <span className="lg:hidden">
              {aba === "visao" ? "Financeiro" : aba === "mais" ? "Mais" : ABAS.find((a) => a.id === aba)?.nome}
            </span>
            <span className="hidden lg:inline">Financeiro</span>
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

      <div className="mb-6 hidden gap-1 overflow-x-auto border-b border-slate-200 lg:flex">
        {ABAS.map((a) => (
          <button
            key={a.id}
            onClick={() => setAba(a.id)}
            className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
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
          {aba === "visao" && <InstalarApp />}
          {aba === "visao" && (
            <VisaoGeral cadastros={cadastros} versao={versao} onAlterado={salvo} onIrCaixinhas={() => irPara("caixinhas")} />
          )}
          {aba === "caixinhas" && <Caixinhas cadastros={cadastros} versao={versao} onAlterado={salvo} />}
          {aba === "mais" && (
            <div className="space-y-3">
              {[
                { id: "relatorios" as Aba, nome: "Relatórios", desc: "Período, gráficos, PDF e planilha", icone: FileText },
                { id: "config" as Aba, nome: "Cadastros", desc: "Pessoas, categorias e aplicativo", icone: Settings },
              ].map((x) => (
                <button key={x.id} onClick={() => irPara(x.id)} className="cartao flex w-full items-center gap-4 p-4 text-left active:scale-[0.99]">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-[#2B7DE9]">
                    <x.icone size={22} />
                  </span>
                  <span className="flex-1">
                    <span className="block font-semibold text-slate-900">{x.nome}</span>
                    <span className="block text-sm text-slate-500">{x.desc}</span>
                  </span>
                  <ChevronRight size={20} className="text-slate-400" />
                </button>
              ))}
              <InstalarApp variante="login" />
            </div>
          )}
          {aba === "lancar" && (
            <Lancar cadastros={cadastros} versao={versao} onAlterado={salvo} onVerMes={() => irPara("lancamentos")} />
          )}
          {aba === "lancamentos" && <Lancamentos cadastros={cadastros} versao={versao} onAlterado={salvo} />}
          {aba === "relatorios" && <Relatorios cadastros={cadastros} versao={versao} />}
          {aba === "config" && <Configuracoes cadastros={cadastros} onAlterado={carregarCadastros} />}
        </>
      )}

      {/* Celular: botão + e barra de baixo, como app */}
      {cadastros && aba !== "lancar" && (
        <button
          onClick={() => irPara("lancar")}
          aria-label="Lançar"
          className="fixed right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#2B7DE9] to-[#10B981] text-white shadow-xl shadow-blue-500/30 active:scale-95 lg:hidden"
          style={{ bottom: "calc(5.25rem + env(safe-area-inset-bottom))" }}
        >
          <Plus size={28} />
        </button>
      )}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden print:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid grid-cols-5">
          {BARRA.map((b) => (
            <button
              key={b.id}
              onClick={() => irPara(b.id)}
              className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${
                aba === b.id || b.tambem?.includes(aba) ? "text-[#2B7DE9]" : "text-slate-500"
              }`}
            >
              <span className="flex h-7 items-center">
                <b.icone size={b.id === "lancar" ? 27 : 22} strokeWidth={aba === b.id || b.tambem?.includes(aba) ? 2.4 : 1.8} />
              </span>
              {b.nome}
            </button>
          ))}
        </div>
      </nav>

      {novo && cadastros && (
        <FormLancamento cadastros={cadastros} tipoInicial={novo} onFechar={() => setNovo(null)} onSalvo={salvo} />
      )}
    </div>
  );
}
