"use client";

import { useEffect, useState } from "react";
import { ATALHOS, dataBR, dinheiro, periodoAtalho, type Atalho } from "@/lib/sistema/formato";
import { Carregando, ErroApi, Kpi, SemBanco, Vazio, api } from "../financeiro/comum";

interface Dados {
  resumo: { servicos: number; faturado: number; orcamentos: number; aprovados: number; assinados: number; a_receber: number };
  porTipo: Array<{ nome: string; qtd: number; total: number }>;
  porTecnico: Array<{ nome: string; qtd: number; total: number; comissao: number; pct: number }>;
  porOrigem: Array<{ origem: string; campanha: string | null; leads: number; fecharam: number; faturado: number }>;
  termos: Array<{ termo: string; leads: number; fecharam: number }>;
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

export default function Resultados() {
  const [atalho, setAtalho] = useState<Atalho | "custom">("mes");
  const [periodo, setPeriodo] = useState(() => periodoAtalho("mes"));
  const [d, setD] = useState<Dados | null>(null);
  const [erro, setErro] = useState<ErroApi | null>(null);

  useEffect(() => {
    let ativo = true;
    api<Dados>(`/api/sis/resultados?de=${periodo.de}&ate=${periodo.ate}`)
      .then((j) => ativo && setD(j))
      .catch((e) => ativo && setErro(e instanceof ErroApi ? e : new ErroApi("Erro inesperado.", 500)));
    return () => {
      ativo = false;
    };
  }, [periodo]);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2B7DE9]">Invertech Palmas</p>
        <h1 className="font-outfit text-2xl font-bold text-slate-900 sm:text-3xl">Resultados</h1>
        <p className="text-sm text-slate-500">Serviços, técnicos e de onde vêm os clientes que fecham.</p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label>
          <span className="rotulo">Período</span>
          <select
            className="campo w-48"
            value={atalho}
            onChange={(e) => {
              const v = e.target.value as Atalho | "custom";
              setAtalho(v);
              if (v !== "custom") setPeriodo(periodoAtalho(v));
            }}
          >
            {ATALHOS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nome}
              </option>
            ))}
            <option value="custom">Escolher datas…</option>
          </select>
        </label>
        {atalho === "custom" && (
          <>
            <label>
              <span className="rotulo">De</span>
              <input type="date" className="campo" value={periodo.de} onChange={(e) => setPeriodo({ ...periodo, de: e.target.value })} />
            </label>
            <label>
              <span className="rotulo">Até</span>
              <input type="date" className="campo" value={periodo.ate} onChange={(e) => setPeriodo({ ...periodo, ate: e.target.value })} />
            </label>
          </>
        )}
        <p className="pb-2 text-sm text-slate-500">
          {dataBR(periodo.de)} a {dataBR(periodo.ate)}
        </p>
      </div>

      {erro ? (
        erro.codigo === "SEM_BANCO" ? <SemBanco /> : <div className="cartao p-6 text-sm text-red-700">{erro.message}</div>
      ) : !d ? (
        <Carregando />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi titulo="Faturado em serviços" valor={dinheiro(d.resumo.faturado)} cor="#10B981" detalhe={`${d.resumo.servicos} serviço${d.resumo.servicos === 1 ? "" : "s"} concluído${d.resumo.servicos === 1 ? "" : "s"}`} />
            <Kpi titulo="Ticket médio" valor={dinheiro(d.resumo.servicos ? d.resumo.faturado / d.resumo.servicos : 0)} />
            <Kpi titulo="Orçamentos aprovados" valor={pct(d.resumo.aprovados, d.resumo.orcamentos)} detalhe={`${d.resumo.aprovados} de ${d.resumo.orcamentos} criados`} cor="#2B7DE9" />
            <Kpi titulo="Recibos assinados" valor={pct(d.resumo.assinados, d.resumo.servicos)} detalhe={d.resumo.a_receber ? `${dinheiro(d.resumo.a_receber)} a receber (total)` : undefined} />
          </div>

          <Tabela
            titulo="De onde vêm os clientes (leads do período)"
            explicacao="Quantos chegaram por cada origem/campanha, quantos já fecharam serviço e quanto já faturaram."
            cab={["Origem / campanha", "Leads", "Fecharam", "Conversão", "Faturado"]}
            linhas={d.porOrigem.map((o) => [
              o.campanha ? `${o.origem} · ${o.campanha}` : o.origem,
              String(o.leads),
              String(o.fecharam),
              pct(o.fecharam, o.leads),
              dinheiro(o.faturado),
            ])}
          />

          {d.termos.length > 0 && (
            <Tabela
              titulo="Buscas do Google que trouxeram leads"
              cab={["O que a pessoa buscou", "Leads", "Fecharam"]}
              linhas={d.termos.map((t) => [t.termo, String(t.leads), String(t.fecharam)])}
            />
          )}

          <div className="grid gap-5 lg:grid-cols-2">
            <Tabela
              titulo="Serviços por tipo"
              cab={["Serviço", "Qtd", "Total", "Médio"]}
              linhas={d.porTipo.map((t) => [t.nome, String(t.qtd), dinheiro(t.total), dinheiro(t.total / t.qtd)])}
            />
            <Tabela
              titulo="Por técnico"
              explicacao="Comissão pelo % cadastrado em Equipe no momento da conclusão."
              cab={["Técnico", "Serviços", "Total", "Comissão"]}
              linhas={d.porTecnico.map((t) => [t.nome, String(t.qtd), dinheiro(t.total), dinheiro(t.comissao)])}
            />
          </div>
        </>
      )}
    </div>
  );
}

function Tabela({ titulo, explicacao, cab, linhas }: { titulo: string; explicacao?: string; cab: string[]; linhas: string[][] }) {
  return (
    <div className="cartao p-4 sm:p-5">
      <h2 className="font-outfit font-semibold text-slate-900">{titulo}</h2>
      {explicacao && <p className="text-xs text-slate-500">{explicacao}</p>}
      {linhas.length === 0 ? (
        <Vazio texto="Nada no período." />
      ) : (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full whitespace-nowrap text-sm">
            <thead>
              <tr className="text-xs uppercase tracking-wide text-slate-500">
                {cab.map((c, i) => (
                  <th key={c} className={`py-2 font-semibold ${i ? "pl-3 text-right" : "pr-3 text-left"}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map((l, k) => (
                <tr key={k} className="border-t border-slate-100">
                  {l.map((c, i) => (
                    <td key={i} className={`py-2 ${i ? "pl-3 text-right" : "pr-3 font-medium text-slate-800"}`}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
