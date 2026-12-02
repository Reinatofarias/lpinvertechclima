"use client";

import { useMemo, useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, ChevronLeft, ChevronRight, Clock, PiggyBank, Scale } from "lucide-react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { nomeCentro, type Lancamento } from "@/lib/sistema/tipos";
import {
  addMeses,
  agrupar,
  dataBR,
  dinheiro,
  eixo,
  fimMes,
  hojeISO,
  inicioMes,
  isoData,
  porCategoria,
  porMes,
  rotuloMes,
  rotuloMesLongo,
  totais,
} from "@/lib/sistema/formato";
import {
  COR_ENTRADA,
  COR_SAIDA,
  COR_SALDO,
  Carregando,
  Kpi,
  PALETA,
  SeletorCentro,
  Vazio,
  api,
  paramsCentro,
  useLancamentos,
  type Cadastros,
} from "./comum";
import FormLancamento from "./FormLancamento";
import { filtrarPorCentro, useCaixinhas } from "./Caixinhas";

export default function VisaoGeral({
  cadastros,
  versao,
  onAlterado,
  onIrCaixinhas,
}: {
  cadastros: Cadastros;
  versao: number;
  onAlterado: () => void;
  onIrCaixinhas: () => void;
}) {
  const [mes, setMes] = useState(() => inicioMes());
  const [centro, setCentro] = useState("todos");
  const [editar, setEditar] = useState<Lancamento | null>(null);

  const mesISO = isoData(mes).slice(0, 7);
  const de12 = isoData(addMeses(mes, -11));
  const ate = isoData(fimMes(mes));

  // 12 meses até o mês escolhido (para o gráfico); o mês em si sai daqui também.
  const params = useMemo(
    () => ({ de: de12, ate, ...paramsCentro(centro), v: String(versao) }),
    [de12, ate, centro, versao],
  );
  const { dados, carregando, recarregar } = useLancamentos(params);

  const cx = useCaixinhas(`${mesISO}-01`, ate, versao);
  const caixinhasFiltradas = filtrarPorCentro(cx.dados, centro);
  const guardadoTotal = caixinhasFiltradas.reduce((a, c) => a + c.saldo_ate, 0);
  const guardadoMes = caixinhasFiltradas.reduce((a, c) => a + c.guardou + c.rendeu - c.resgatou, 0);

  const doMes = useMemo(() => dados.filter((l) => l.data.startsWith(mesISO)), [dados, mesISO]);
  const t = totais(doMes);
  const serie = porMes(dados, de12, ate).map((g) => ({ ...g, rotulo: rotuloMes(g.nome) }));
  const despesasCat = porCategoria(doMes, "despesa");
  const porCentro = agrupar(doMes, (l) => nomeCentro(l)).sort((a, b) => a.nome.localeCompare(b.nome));

  const hoje = hojeISO();
  const pendentes = dados
    .filter((l) => l.status === "pendente" && (l.vencimento ?? l.data) <= ate)
    .sort((a, b) => (a.vencimento ?? a.data).localeCompare(b.vencimento ?? b.data))
    .slice(0, 12);

  async function marcarPago(l: Lancamento) {
    await api(`/api/fin/lancamentos/${l.id}`, { method: "PATCH", body: JSON.stringify({ status: "pago" }) });
    recarregar();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button onClick={() => setMes(addMeses(mes, -1))} className="btn-secundario px-2" aria-label="Mês anterior">
            <ChevronLeft size={18} />
          </button>
          <span className="min-w-[170px] text-center font-outfit text-lg font-semibold text-slate-900">
            {rotuloMesLongo(mesISO)}
          </span>
          <button onClick={() => setMes(addMeses(mes, 1))} className="btn-secundario px-2" aria-label="Próximo mês">
            <ChevronRight size={18} />
          </button>
        </div>
        <SeletorCentro valor={centro} onChange={setCentro} pessoas={cadastros.pessoas} />
      </div>

      {carregando && dados.length === 0 ? (
        <Carregando />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi titulo="Entradas" valor={dinheiro(t.entradas)} cor={COR_ENTRADA} icone={<ArrowUpCircle size={18} />} />
            <Kpi titulo="Saídas" valor={dinheiro(t.saidas)} cor={COR_SAIDA} icone={<ArrowDownCircle size={18} />} />
            <Kpi
              titulo="Resultado do mês"
              valor={dinheiro(t.saldo)}
              cor={t.saldo >= 0 ? COR_SALDO : COR_SAIDA}
              icone={<Scale size={18} />}
              detalhe={`${t.qtd} lançamento${t.qtd === 1 ? "" : "s"}`}
            />
            <Kpi
              titulo="Pendentes no mês"
              valor={dinheiro(t.aPagar)}
              cor="#B45309"
              icone={<Clock size={18} />}
              detalhe={`a pagar · ${dinheiro(t.aReceber)} a receber`}
            />
          </div>

          <button
            onClick={onIrCaixinhas}
            className="flex w-full items-center gap-4 rounded-2xl bg-gradient-to-r from-[#0C2D6B] to-[#2B7DE9] p-4 text-left text-white shadow-sm active:scale-[0.99] sm:p-5"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
              <PiggyBank size={24} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold uppercase tracking-wide text-white/70">Guardado nas caixinhas</span>
              <span className="block font-outfit text-2xl font-bold">{dinheiro(guardadoTotal)}</span>
              <span className="block text-sm text-white/80">
                {guardadoMes >= 0 ? "+ " : "– "}
                {dinheiro(Math.abs(guardadoMes))} neste mês
              </span>
            </span>
            <ChevronRight size={20} className="shrink-0 text-white/60" />
          </button>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="cartao p-5 lg:col-span-2">
              <h3 className="font-outfit font-semibold text-slate-900">Entradas x saídas · últimos 12 meses</h3>
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={serie} margin={{ left: 0, right: 8, top: 8 }}>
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
                    <Line dataKey="saldo" name="Resultado" stroke={COR_SALDO} strokeWidth={2} dot={{ r: 3 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="cartao p-5">
              <h3 className="font-outfit font-semibold text-slate-900">Para onde foi o dinheiro</h3>
              {despesasCat.length === 0 ? (
                <Vazio texto="Nenhuma saída neste mês." />
              ) : (
                <>
                  <div className="h-44">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={despesasCat} dataKey="valor" nameKey="nome" innerRadius={45} outerRadius={75} paddingAngle={2}>
                          {despesasCat.map((_, i) => (
                            <Cell key={i} fill={PALETA[i % PALETA.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(v) => dinheiro(Number(v))} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {despesasCat.slice(0, 6).map((c, i) => (
                      <li key={c.nome} className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PALETA[i % PALETA.length] }} />
                        <span className="flex-1 truncate text-slate-600">{c.nome}</span>
                        <span className="font-medium text-slate-900">{dinheiro(c.valor)}</span>
                        <span className="w-10 text-right text-xs text-slate-400">{Math.round(c.pct * 100)}%</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="cartao p-5">
              <h3 className="font-outfit font-semibold text-slate-900">Por centro no mês</h3>
              {porCentro.length === 0 ? (
                <Vazio texto="Sem lançamentos neste mês." />
              ) : (
                <div className="-mx-1 overflow-x-auto px-1">
                <table className="mt-3 w-full whitespace-nowrap text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                      <th className="py-2 pr-3 font-semibold">Centro</th>
                      <th className="py-2 text-right font-semibold">Entradas</th>
                      <th className="py-2 text-right font-semibold">Saídas</th>
                      <th className="py-2 text-right font-semibold">Resultado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {porCentro.map((g) => (
                      <tr key={g.nome} className="border-t border-slate-100">
                        <td className="py-2.5 pr-3 font-medium text-slate-800">{g.nome}</td>
                        <td className="py-2.5 pl-3 text-right text-emerald-600">{dinheiro(g.entradas)}</td>
                        <td className="py-2.5 pl-3 text-right text-red-600">{dinheiro(g.saidas)}</td>
                        <td className={`py-2.5 pl-3 text-right font-semibold ${g.saldo >= 0 ? "text-slate-900" : "text-red-600"}`}>
                          {dinheiro(g.saldo)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              )}
            </div>

            <div className="cartao p-5">
              <h3 className="font-outfit font-semibold text-slate-900">Contas pendentes até o fim do mês</h3>
              {pendentes.length === 0 ? (
                <Vazio texto="Nada pendente. 👍" />
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {pendentes.map((l) => {
                    const venc = l.vencimento ?? l.data;
                    const atrasado = venc < hoje;
                    return (
                      <li key={l.id} className="flex items-center gap-3 py-2.5">
                        <button onClick={() => setEditar(l)} className="min-w-0 flex-1 text-left">
                          <p className="truncate text-sm font-medium text-slate-800">{l.descricao}</p>
                          <p className={`text-xs ${atrasado ? "font-semibold text-red-600" : "text-slate-500"}`}>
                            {atrasado ? "Venceu" : "Vence"} {dataBR(venc)} · {nomeCentro(l)}
                          </p>
                        </button>
                        <span className={`text-sm font-semibold ${l.tipo === "receita" ? "text-emerald-600" : "text-red-600"}`}>
                          {l.tipo === "receita" ? "+" : "-"}
                          {dinheiro(l.valor)}
                        </span>
                        <button onClick={() => marcarPago(l)} className="btn-secundario px-2.5 py-1 text-xs">
                          {l.tipo === "receita" ? "Recebido" : "Pago"}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </>
      )}

      {editar && (
        <FormLancamento
          cadastros={cadastros}
          lancamento={editar}
          onFechar={() => setEditar(null)}
          onSalvo={() => {
            setEditar(null);
            onAlterado();
          }}
        />
      )}
    </div>
  );
}
