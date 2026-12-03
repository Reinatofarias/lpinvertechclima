"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, BarChart3, FileText, LayoutDashboard, ListChecks, PiggyBank, PlusCircle, Settings } from "lucide-react";
import { Abas, Cabecalho } from "../ui";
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
  { id: "config", nome: "Categorias e pessoas", icone: Settings },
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
      <Cabecalho
        titulo="Financeiro"
        descricao={
          aba === "lancar"
            ? "Registre o que entrou ou saiu, da empresa ou pessoal."
            : aba === "caixinhas"
              ? "Dinheiro separado por objetivo."
              : "Empresa e gastos pessoais em um só lugar."
        }
        acoes={
          cadastros && (
            <div className="hidden gap-2 sm:flex">
              <button onClick={() => setNovo("receita")} className="btn-secundario">
                <ArrowUpCircle size={16} className="text-positivo" /> Entrada
              </button>
              <button onClick={() => setNovo("despesa")} className="btn-secundario">
                <ArrowDownCircle size={16} className="text-negativo" /> Saída
              </button>
            </div>
          )
        }
      />

      <Abas abas={ABAS} ativa={aba} onChange={irPara} />

      {erro ? (
        erro.codigo === "SEM_BANCO" ? (
          <SemBanco />
        ) : (
          <div className="cartao p-6 text-sm text-negativo">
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
