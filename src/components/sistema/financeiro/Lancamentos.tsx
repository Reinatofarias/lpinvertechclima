"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Circle, Pencil, Search, SlidersHorizontal } from "lucide-react";
import { nomeCentro, type Lancamento } from "@/lib/sistema/tipos";
import { ATALHOS, dataBR, dinheiro, periodoAtalho, totais, type Atalho } from "@/lib/sistema/formato";
import { Carregando, SeletorCentro, Vazio, api, paramsCentro, useLancamentos, type Cadastros } from "./comum";
import FormLancamento from "./FormLancamento";
import { ItemLancamento } from "./Lancar";
import { EtiquetaParcela } from "./Parcelamento";

export default function Lancamentos({
  cadastros,
  versao,
  onAlterado,
}: {
  cadastros: Cadastros;
  versao: number;
  onAlterado: () => void;
}) {
  const [atalho, setAtalho] = useState<Atalho | "custom">("mes");
  const [periodo, setPeriodo] = useState(() => periodoAtalho("mes"));
  const [centro, setCentro] = useState("todos");
  const [tipo, setTipo] = useState("");
  const [status, setStatus] = useState("");
  const [categoria, setCategoria] = useState("");
  const [lancadoPor, setLancadoPor] = useState("");
  const [busca, setBusca] = useState("");
  const [buscaAplicada, setBuscaAplicada] = useState("");
  const [editar, setEditar] = useState<Lancamento | null>(null);
  const [verFiltros, setVerFiltros] = useState(false);

  const params = useMemo(() => {
    const p: Record<string, string> = { de: periodo.de, ate: periodo.ate, ...paramsCentro(centro), v: String(versao) };
    if (tipo) p.tipo = tipo;
    if (status) p.status = status;
    if (categoria) p.categoria = categoria;
    if (lancadoPor) p.lancadoPor = lancadoPor;
    if (buscaAplicada) p.busca = buscaAplicada;
    return p;
  }, [periodo, centro, tipo, status, categoria, lancadoPor, buscaAplicada, versao]);

  const { dados, carregando, erro, recarregar } = useLancamentos(params);
  const t = totais(dados);

  async function alternarStatus(l: Lancamento) {
    await api(`/api/fin/lancamentos/${l.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: l.status === "pago" ? "pendente" : "pago" }),
    });
    recarregar();
  }

  return (
    <div className="space-y-4">
      <div className="cartao p-4 space-y-3">
        <div className="flex flex-wrap items-end gap-3">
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
          <button
            type="button"
            onClick={() => setVerFiltros(!verFiltros)}
            className={`btn-secundario md:hidden ${verFiltros ? "border-marca text-marca-tinta" : ""}`}
          >
            <SlidersHorizontal size={16} /> Filtros
          </button>
          <div className={verFiltros ? "contents" : "hidden md:contents"}>
          <label>
            <span className="rotulo">Tipo</span>
            <select className="campo w-44" value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="">Entradas e saídas</option>
              <option value="receita">Só entradas</option>
              <option value="despesa">Só saídas</option>
            </select>
          </label>
          <label>
            <span className="rotulo">Situação</span>
            <select className="campo w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Todas</option>
              <option value="pago">Pagas/recebidas</option>
              <option value="pendente">Pendentes</option>
            </select>
          </label>
          <label>
            <span className="rotulo">Categoria</span>
            <select className="campo w-48" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
              <option value="">Todas</option>
              {cadastros.categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.tipo === "receita" ? "↑ " : "↓ "}
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="rotulo">Lançado por</span>
            <select className="campo w-32" value={lancadoPor} onChange={(e) => setLancadoPor(e.target.value)}>
              <option value="">Todos</option>
              {cadastros.pessoas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </label>
          <form
            className="flex-1 min-w-[180px]"
            onSubmit={(e) => {
              e.preventDefault();
              setBuscaAplicada(busca.trim());
            }}
          >
            <span className="rotulo">Buscar</span>
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                className="campo pl-9"
                placeholder="Descrição ou observação"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                onBlur={() => setBuscaAplicada(busca.trim())}
              />
            </div>
          </form>
          </div>
        </div>
        <div className="-mx-1 overflow-x-auto px-1">
          <SeletorCentro valor={centro} onChange={setCentro} pessoas={cadastros.pessoas} incluirPessoalTodos />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-sm">
        <Resumo nome="Entradas" valor={dinheiro(t.entradas)} cor="text-positivo" />
        <Resumo nome="Saídas" valor={dinheiro(t.saidas)} cor="text-negativo" />
        <Resumo nome="Resultado" valor={dinheiro(t.saldo)} cor={t.saldo >= 0 ? "text-marca" : "text-negativo"} />
        <Resumo nome="Lançamentos" valor={String(t.qtd)} cor="text-tinta" />
      </div>

      <div className="cartao overflow-hidden">
        {erro ? (
          <p className="p-6 text-sm text-negativo">{erro.message}</p>
        ) : carregando && dados.length === 0 ? (
          <Carregando />
        ) : dados.length === 0 ? (
          <Vazio texto="Nenhum lançamento com esses filtros." />
        ) : (
          <>
          <ul className="divide-y divide-slate-100 md:hidden">
            {dados.map((l) => (
              <ItemLancamento key={l.id} l={l} onClick={() => setEditar(l)} />
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Data</th>
                  <th className="px-4 py-3 font-semibold">Descrição</th>
                  <th className="px-4 py-3 font-semibold hidden md:table-cell">Centro</th>
                  <th className="px-4 py-3 font-semibold hidden lg:table-cell">Categoria</th>
                  <th className="px-4 py-3 font-semibold hidden lg:table-cell">Lançado por</th>
                  <th className="px-4 py-3 font-semibold text-right">Valor</th>
                  <th className="px-4 py-3 font-semibold text-center">Situação</th>
                  <th className="px-2 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dados.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">{dataBR(l.data)}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{l.descricao}</p>
                      {l.parcela_num ? (
                        <p className="mt-0.5">
                          <EtiquetaParcela l={l} />
                        </p>
                      ) : null}
                      <p className="text-xs text-slate-500 md:hidden">{nomeCentro(l)}</p>
                      {l.forma_pagamento && <p className="text-xs text-slate-400 hidden md:block">{l.forma_pagamento}</p>}
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      <span
                        className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
                          l.centro === "empresa" ? "bg-marca-suave text-marca-tinta" : "bg-violet-50 text-violet-700"
                        }`}
                      >
                        {nomeCentro(l)}
                      </span>
                    </td>
                    <td className="px-4 py-3 hidden lg:table-cell text-slate-600">{l.categoria_nome ?? "—"}</td>
                    <td className="px-4 py-3 hidden lg:table-cell text-slate-600">{l.lancado_por_nome ?? "—"}</td>
                    <td
                      className={`px-4 py-3 text-right font-semibold whitespace-nowrap ${
                        l.tipo === "receita" ? "text-positivo" : "text-negativo"
                      }`}
                    >
                      {l.tipo === "receita" ? "+ " : "- "}
                      {dinheiro(l.valor)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => alternarStatus(l)}
                        title="Clique para mudar"
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                          l.status === "pago" ? "bg-emerald-50 text-positivo" : "bg-amber-50 text-alerta"
                        }`}
                      >
                        {l.status === "pago" ? <CheckCircle2 size={13} /> : <Circle size={13} />}
                        {l.status === "pago" ? (l.tipo === "receita" ? "Recebido" : "Pago") : "Pendente"}
                      </button>
                    </td>
                    <td className="px-2 py-3">
                      <button onClick={() => setEditar(l)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Editar">
                        <Pencil size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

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

function Resumo({ nome, valor, cor }: { nome: string; valor: string; cor: string }) {
  return (
    <div className="cartao px-4 py-3">
      <p className="text-xs text-slate-500">{nome}</p>
      <p className={`text-lg font-semibold ${cor}`}>{valor}</p>
    </div>
  );
}
