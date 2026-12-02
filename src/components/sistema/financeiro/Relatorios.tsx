"use client";

import { useMemo, useState } from "react";
import { Download, FileSpreadsheet, Loader2 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { nomeCentro, nomeDono } from "@/lib/sistema/tipos";
import { filtrarPorCentro, useCaixinhas } from "./Caixinhas";
import {
  ATALHOS,
  agrupar,
  dataBR,
  dinheiro,
  eixo,
  periodoAtalho,
  porCategoria,
  porMes,
  rotuloMes,
  totais,
  type Atalho,
} from "@/lib/sistema/formato";
import { baixarCsv, gerarRelatorioPdf } from "@/lib/sistema/relatorioPdf";
import {
  COR_ENTRADA,
  COR_SAIDA,
  Carregando,
  Kpi,
  SeletorCentro,
  Vazio,
  nomeFiltroCentro,
  paramsCentro,
  useLancamentos,
  type Cadastros,
} from "./comum";

export default function Relatorios({ cadastros, versao }: { cadastros: Cadastros; versao: number }) {
  const [atalho, setAtalho] = useState<Atalho | "custom">("mes");
  const [periodo, setPeriodo] = useState(() => periodoAtalho("mes"));
  const [centro, setCentro] = useState("todos");
  const [incluirLista, setIncluirLista] = useState(true);
  const [gerando, setGerando] = useState(false);

  const params = useMemo(
    () => ({ de: periodo.de, ate: periodo.ate, ...paramsCentro(centro), v: String(versao) }),
    [periodo, centro, versao],
  );
  const { dados, carregando } = useLancamentos(params);
  const t = totais(dados);
  const meses = porMes(dados, periodo.de, periodo.ate).map((m) => ({ ...m, rotulo: rotuloMes(m.nome) }));
  const centros = agrupar(dados, (l) => nomeCentro(l)).sort((a, b) => a.nome.localeCompare(b.nome));
  const catDesp = porCategoria(dados, "despesa");
  const catRec = porCategoria(dados, "receita");
  const filtroNome = nomeFiltroCentro(centro, cadastros.pessoas);
  const cx = useCaixinhas(periodo.de, periodo.ate, versao, true);
  const caixinhas = filtrarPorCentro(cx.dados, centro).filter(
    (c) => !c.arquivada || c.saldo_ate !== 0 || c.guardou || c.resgatou || c.rendeu,
  );

  async function pdf() {
    setGerando(true);
    try {
      await gerarRelatorioPdf({ de: periodo.de, ate: periodo.ate, filtro: filtroNome, lancamentos: dados, incluirLista, caixinhas });
    } finally {
      setGerando(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="cartao p-4 flex flex-wrap items-end gap-3">
        <label>
          <span className="rotulo">Período</span>
          <select
            className="campo w-44"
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
        <div>
          <span className="rotulo">Centro</span>
          <SeletorCentro valor={centro} onChange={setCentro} pessoas={cadastros.pessoas} incluirPessoalTodos />
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={incluirLista} onChange={(e) => setIncluirLista(e.target.checked)} />
            Incluir lista de lançamentos
          </label>
          <button onClick={() => baixarCsv(dados, periodo.de, periodo.ate)} disabled={!dados.length} className="btn-secundario">
            <FileSpreadsheet size={16} /> Planilha
          </button>
          <button onClick={pdf} disabled={gerando || !dados.length} className="btn-primario">
            {gerando ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Baixar PDF
          </button>
        </div>
      </div>

      <p className="text-sm text-slate-500">
        {dataBR(periodo.de)} a {dataBR(periodo.ate)} · {filtroNome}
      </p>

      {carregando && !dados.length ? (
        <Carregando />
      ) : !dados.length ? (
        <div className="cartao">
          <Vazio texto="Nenhum lançamento neste período." />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi titulo="Entradas" valor={dinheiro(t.entradas)} cor={COR_ENTRADA} />
            <Kpi titulo="Saídas" valor={dinheiro(t.saidas)} cor={COR_SAIDA} />
            <Kpi titulo="Resultado" valor={dinheiro(t.saldo)} cor={t.saldo >= 0 ? "#2B7DE9" : COR_SAIDA} />
            <Kpi titulo="Pendente" valor={dinheiro(t.aPagar)} cor="#B45309" detalhe={`a pagar · ${dinheiro(t.aReceber)} a receber`} />
          </div>

          {meses.length > 1 && (
            <div className="cartao p-5">
              <h3 className="font-outfit font-semibold text-slate-900">Mês a mês</h3>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={meses}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="rotulo" tick={{ fontSize: 12, fill: "#64748b" }} tickLine={false} axisLine={false} />
                    <YAxis
                      tickFormatter={(v) => eixo(Number(v))}
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      tickLine={false}
                      axisLine={false}
                      width={56}
                    />
                    <Tooltip formatter={(v) => dinheiro(Number(v))} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="entradas" name="Entradas" fill={COR_ENTRADA} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="saidas" name="Saídas" fill={COR_SAIDA} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Tabela
              titulo="Por centro"
              cab={["Centro", "Entradas", "Saídas", "Resultado"]}
              linhas={centros.map((c) => [c.nome, dinheiro(c.entradas), dinheiro(c.saidas), dinheiro(c.saldo)])}
            />
            <Barras titulo="Saídas por categoria" itens={catDesp} cor={COR_SAIDA} />
            <Barras titulo="Entradas por categoria" itens={catRec} cor={COR_ENTRADA} />
            {caixinhas.length > 0 && (
              <Tabela
                titulo="Caixinhas"
                cab={["Caixinha", "Saldo no fim", "Guardou", "Rendeu", "Resgatou"]}
                linhas={caixinhas.map((c) => [
                  `${c.emoji} ${c.nome}`,
                  dinheiro(c.saldo_ate),
                  dinheiro(c.guardou),
                  dinheiro(c.rendeu),
                  dinheiro(c.resgatou),
                ])}
                rodape={`Total guardado: ${dinheiro(caixinhas.reduce((a, c) => a + c.saldo_ate, 0))}`}
                dono={caixinhas.map((c) => nomeDono(c))}
              />
            )}
            {meses.length > 1 && (
              <Tabela
                titulo="Resumo por mês"
                cab={["Mês", "Entradas", "Saídas", "Resultado"]}
                linhas={meses.map((m) => [m.rotulo, dinheiro(m.entradas), dinheiro(m.saidas), dinheiro(m.saldo)])}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Tabela({
  titulo,
  cab,
  linhas,
  rodape,
  dono,
}: {
  titulo: string;
  cab: string[];
  linhas: string[][];
  rodape?: string;
  dono?: string[];
}) {
  return (
    <div className="cartao p-5">
      <h3 className="font-outfit font-semibold text-slate-900">{titulo}</h3>
      <div className="overflow-x-auto">
      <table className="mt-3 w-full whitespace-nowrap text-sm">
        <thead>
          <tr className="text-xs uppercase tracking-wide text-slate-500">
            {cab.map((c, i) => (
              <th key={c} className={`py-2 font-semibold ${i ? "text-right" : "text-left"}`}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, li) => (
            <tr key={`${l[0]}-${li}`} className="border-t border-slate-100">
              {l.map((c, i) => (
                <td key={i} className={`py-2 ${i ? "pl-3 text-right" : "pr-3 font-medium text-slate-800"}`}>
                  {c}
                  {i === 0 && dono && <span className="block text-xs font-normal text-slate-400">{dono[li]}</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {rodape && <p className="mt-3 text-right text-sm font-semibold text-slate-900">{rodape}</p>}
    </div>
  );
}

function Barras({ titulo, itens, cor }: { titulo: string; itens: Array<{ nome: string; valor: number; pct: number }>; cor: string }) {
  return (
    <div className="cartao p-5">
      <h3 className="font-outfit font-semibold text-slate-900">{titulo}</h3>
      {!itens.length ? (
        <Vazio texto="Nada no período." />
      ) : (
        <ul className="mt-3 space-y-2.5">
          {itens.map((c) => (
            <li key={c.nome}>
              <div className="flex justify-between text-sm">
                <span className="text-slate-700">{c.nome}</span>
                <span className="font-medium text-slate-900">
                  {dinheiro(c.valor)} <span className="text-xs text-slate-400">· {Math.round(c.pct * 100)}%</span>
                </span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-slate-100">
                <div className="h-2 rounded-full" style={{ width: `${Math.max(2, c.pct * 100)}%`, background: cor }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
