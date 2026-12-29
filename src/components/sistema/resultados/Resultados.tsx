"use client";

import { Cabecalho } from "../ui";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ATALHOS, dataBR, dinheiro, periodoAtalho, type Atalho } from "@/lib/sistema/formato";
import { Carregando, ErroApi, Kpi, SemBanco, Vazio, api } from "../financeiro/comum";

interface Dados {
  resumo: { servicos: number; faturado: number; orcamentos: number; aprovados: number; assinados: number; a_receber: number; material: number; comissao: number };
  porTipo: Array<{ nome: string; qtd: number; total: number; material: number; comissao: number }>;
  servicos: Array<{ id: number; tipo: string; cliente: string; concluido_em: string; valor: number; material: number; comissao: number; tecnicos: string | null }>;
  porTecnico: Array<{ nome: string; qtd: number; total: number; comissao: number; em_equipe: number }>;
  porOrigem: Array<{ origem: string; campanha: string | null; leads: number; fecharam: number; faturado: number }>;
  termos: Array<{ termo: string; leads: number; fecharam: number }>;
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

const lucro = (valor: number, c: { material: number; comissao: number }) => valor - c.material - c.comissao;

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
      <Cabecalho titulo="Resultados" descricao="Serviços, técnicos e de onde vêm os clientes que fecham." />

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
        erro.codigo === "SEM_BANCO" ? <SemBanco /> : <div className="cartao p-6 text-sm text-negativo">{erro.message}</div>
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

          <div className="cartao p-4 sm:p-5">
            <h2 className="text-[15px] font-semibold">Lucro dos serviços</h2>
            <p className="text-xs text-slate-500">
              Faturado menos o material que saiu do estoque e a comissão. Não entram aqui aluguel, combustível e outras despesas, nem as mensalidades de contrato.
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                ["Faturado", d.resumo.faturado, "text-tinta"],
                ["Material", -d.resumo.material, "text-slate-600"],
                ["Comissão", -d.resumo.comissao, "text-slate-600"],
                ["Lucro", lucro(d.resumo.faturado, d.resumo), lucro(d.resumo.faturado, d.resumo) < 0 ? "text-negativo" : "text-positivo"],
              ].map(([n, v, cor]) => (
                <div key={n}>
                  <dt className="text-xs text-slate-500">{n}</dt>
                  <dd className={`valor text-lg font-semibold ${cor}`}>{dinheiro(Number(v) || 0)}</dd>
                </div>
              ))}
            </dl>
          </div>

          <Tabela
            titulo="Por técnico"
            explicacao="Serviço feito em equipe entra na conta de cada um, com o valor cheio. A comissão é a porcentagem de cada um sobre esse valor. Para trocar os técnicos, abra o serviço na lista abaixo."
            cab={["Técnico", "Serviços", "Em equipe", "Valor dos serviços", "Comissão"]}
            linhas={d.porTecnico.map((t) => [t.nome, String(t.qtd), String(t.em_equipe), dinheiro(t.total), dinheiro(t.comissao)])}
          />

          <Tabela
            titulo="Serviço por serviço"
            explicacao={d.servicos.length === 200 ? "Os 200 mais recentes do período." : undefined}
            cab={["Serviço", "Data", "Técnicos", "Valor", "Material", "Comissão", "Lucro"]}
            linhas={d.servicos.map((s) => [
              <Link key="l" href={`/sistema/os/${s.id}`} className="link">
                {s.tipo} · {s.cliente}
              </Link>,
              new Date(s.concluido_em).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
              s.tecnicos ?? "—",
              dinheiro(s.valor),
              dinheiro(s.material),
              dinheiro(s.comissao),
              dinheiro(lucro(s.valor, s)),
            ])}
          />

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

          <div>
            <Tabela
              titulo="Serviços por tipo"
              cab={["Serviço", "Qtd", "Total", "Médio", "Lucro"]}
              linhas={d.porTipo.map((t) => [t.nome, String(t.qtd), dinheiro(t.total), dinheiro(t.total / t.qtd), dinheiro(lucro(t.total, t))])}
            />
          </div>
        </>
      )}
    </div>
  );
}

function Tabela({ titulo, explicacao, cab, linhas }: { titulo: string; explicacao?: string; cab: string[]; linhas: React.ReactNode[][] }) {
  return (
    <div className="cartao p-4 sm:p-5">
      <h2 className="text-[15px] font-semibold">{titulo}</h2>
      {explicacao && <p className="text-xs text-slate-500">{explicacao}</p>}
      {linhas.length === 0 ? (
        <Vazio texto="Nada no período." />
      ) : (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full whitespace-nowrap text-sm">
            <thead>
              <tr className="text-xs text-slate-500">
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
