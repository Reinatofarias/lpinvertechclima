"use client";

import { Cabecalho } from "../ui";
import VirarServico from "./VirarServico";
import ComissaoTecnicos, { type ServicoResultado, type TecnicoResultado } from "./ComissaoTecnicos";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ATALHOS, dataBR, dinheiro, periodoAtalho, type Atalho } from "@/lib/sistema/formato";
import { Carregando, ErroApi, Kpi, SemBanco, Vazio, api } from "../financeiro/comum";

interface Dados {
  resumo: { servicos: number; faturado: number; orcamentos: number; aprovados: number; assinados: number; a_receber: number; material: number; comissao: number };
  porTipo: Array<{ nome: string; qtd: number; total: number; material: number; comissao: number }>;
  servicos: ServicoResultado[];
  porTecnico: TecnicoResultado[];
  /** Total de entradas do Financeiro no período. */
  entradas: number;
  outrasEntradas: Array<{ id: number; descricao: string; data: string; valor: number; pode_virar_servico: boolean }>;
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
              Faturado menos o material que saiu do estoque e a comissão dos técnicos. Não entram aqui salários, comissão do administrativo, aluguel, combustível e outras despesas, nem as mensalidades de contrato.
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

          <Conferencia servicos={d.resumo.faturado} entradas={d.entradas} outras={d.outrasEntradas} onMudou={() => setPeriodo({ ...periodo })} />

          <ComissaoTecnicos tecnicos={d.porTecnico} servicos={d.servicos} faturado={d.resumo.faturado} onMudou={() => setPeriodo({ ...periodo })} />

          <Tabela
            titulo="Serviço por serviço"
            explicacao={d.servicos.length === 1000 ? "Os 1.000 mais recentes do período." : undefined}
            cab={["Serviço", "Data", "Técnicos", "Valor", "Material", "Comissão", "Lucro"]}
            linhas={d.servicos.map((s) => [
              <Link key="l" href={`/sistema/os/${s.id}`} className="link">
                {s.tipo} · {s.cliente}
              </Link>,
              dataBR(s.data),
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

/** Por que o faturado daqui é diferente das entradas do Financeiro. */
function Conferencia({ servicos, entradas, outras, onMudou }: { servicos: number; entradas: number; outras: Dados["outrasEntradas"]; onMudou: () => void }) {
  const [virar, setVirar] = useState<Dados["outrasEntradas"][number] | null>(null);
  const soma = outras.reduce((s, l) => s + l.valor, 0);
  // serviço concluído cuja entrada foi apagada ou alterada no Financeiro
  const falta = Math.round((servicos + soma - entradas) * 100) / 100;
  if (!outras.length && !falta) return null;
  return (
    <details className="cartao p-4 text-sm sm:p-5">
      <summary className="cursor-pointer">
        <span className="font-semibold text-tinta">Entradas no Financeiro: {dinheiro(entradas)}</span>
        <span className="mt-1 block text-slate-500">
          {dinheiro(servicos)} de serviços da agenda + {dinheiro(soma)} lançados direto no Financeiro. Toque para ver.
        </span>
        {falta !== 0 && (
          <span className="mt-1 block text-alerta">
            Diferença de {dinheiro(Math.abs(falta))}: a entrada de algum serviço concluído foi apagada ou teve o valor mudado no Financeiro.
          </span>
        )}
      </summary>
      <p className="mt-3 text-xs text-slate-500">Estes não passam pela agenda, por isso não entram no faturado nem na comissão dos técnicos. Se algum foi serviço, toque em Foi serviço.</p>
      <ul className="mt-1 divide-y divide-slate-100">
        {outras.map((l) => (
          <li key={l.id} className="flex justify-between gap-4 py-2">
            <span className="min-w-0">
              {l.descricao}
              <span className="block text-xs text-slate-500">{dataBR(l.data)}</span>
            </span>
            <span className="flex shrink-0 items-center gap-3">
              <span className="valor font-medium text-tinta">{dinheiro(l.valor)}</span>
              {l.pode_virar_servico && (
                <button onClick={() => setVirar(l)} className="btn-secundario min-h-9 px-3 text-sm">
                  Foi serviço
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {virar && (
        <VirarServico
          entrada={virar}
          onFechar={() => setVirar(null)}
          onSalvo={() => {
            setVirar(null);
            onMudou();
          }}
        />
      )}
    </details>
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
