"use client";

import { useMemo, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { nomeCentro, type Lancamento } from "@/lib/sistema/tipos";
import { dataBR, dinheiro, hojeISO, periodoMes } from "@/lib/sistema/formato";
import { Carregando, Vazio, api, useLancamentos, type Cadastros } from "./comum";
import FormLancamento from "./FormLancamento";

// Lançamento rápido, no estilo app: tudo em botões de toque.

const QUEM_LANCOU_KEY = "invertech_quem_lancou";
const FORMAS = ["Pix", "Dinheiro", "Débito", "Crédito", "Boleto"];

function lerLocal(k: string) {
  try {
    return localStorage.getItem(k) ?? "";
  } catch {
    return "";
  }
}

/** Formata o que a pessoa digita como dinheiro: "12345" → "123,45". */
function mascaraValor(txt: string) {
  const dig = txt.replace(/\D/g, "").replace(/^0+/, "").slice(0, 11);
  if (!dig) return "";
  const n = dig.padStart(3, "0");
  const int = n.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${int},${n.slice(-2)}`;
}

export default function Lancar({
  cadastros,
  versao,
  onAlterado,
  onVerMes,
}: {
  cadastros: Cadastros;
  versao: number;
  onAlterado: () => void;
  onVerMes: () => void;
}) {
  const pessoas = cadastros.pessoas.filter((p) => p.ativo);
  const [tipo, setTipo] = useState<"despesa" | "receita">("despesa");
  const [valor, setValor] = useState("");
  const [categoria, setCategoria] = useState<number | null>(null);
  const [deQuem, setDeQuem] = useState<string>("empresa"); // "empresa" ou id da pessoa
  const [quemLancou, setQuemLancou] = useState<string>(() => lerLocal(QUEM_LANCOU_KEY));
  const [forma, setForma] = useState<string>("");
  const [pago, setPago] = useState(true);
  const [descricao, setDescricao] = useState("");
  const [data, setData] = useState(hojeISO);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const [editar, setEditar] = useState<Lancamento | null>(null);

  const [todasCats, setTodasCats] = useState(false);

  // Últimos lançamentos (mês atual)
  const params = useMemo(() => ({ ...periodoMes(), v: String(versao) }), [versao]);
  const { dados, carregando } = useLancamentos(params);

  // Categorias mais usadas no mês aparecem primeiro
  const categorias = useMemo(() => {
    const uso = new Map<number, number>();
    for (const l of dados) if (l.categoria_id) uso.set(l.categoria_id, (uso.get(l.categoria_id) ?? 0) + 1);
    return cadastros.categorias
      .filter((c) => c.ativo && c.tipo === tipo)
      .sort((a, b) => (uso.get(b.id) ?? 0) - (uso.get(a.id) ?? 0) || a.nome.localeCompare(b.nome));
  }, [cadastros.categorias, tipo, dados]);
  const catSelecionada = categoria ?? categorias[0]?.id ?? null;
  const LIMITE = 8;
  const catsVisiveis = todasCats
    ? categorias
    : categorias.slice(0, LIMITE).concat(
        categorias.slice(LIMITE).filter((c) => c.id === catSelecionada),
      );
  const ultimos = [...dados].sort((a, b) => b.id - a.id).slice(0, 8);

  async function lancar() {
    setErro("");
    setOk("");
    const v = Number(valor.replace(/\./g, "").replace(",", "."));
    if (!v) return setErro("Digite o valor.");
    if (!quemLancou) return setErro("Toque em quem está lançando.");
    const cat = categorias.find((c) => c.id === catSelecionada);
    setSalvando(true);
    try {
      await api("/api/fin/lancamentos", {
        method: "POST",
        body: JSON.stringify({
          tipo,
          valor: v,
          descricao: descricao.trim() || cat?.nome || (tipo === "receita" ? "Entrada" : "Saída"),
          data,
          status: pago ? "pago" : "pendente",
          centro: deQuem === "empresa" ? "empresa" : "pessoal",
          pessoa_id: deQuem === "empresa" ? null : Number(deQuem),
          categoria_id: catSelecionada,
          forma_pagamento: forma || null,
          lancado_por_id: Number(quemLancou),
        }),
      });
      try {
        localStorage.setItem(QUEM_LANCOU_KEY, quemLancou);
      } catch {}
      setOk(`${tipo === "receita" ? "Entrada" : "Saída"} de ${dinheiro(v)} lançada.`);
      setValor("");
      setDescricao("");
      setForma("");
      setPago(true);
      onAlterado();
      setTimeout(() => setOk(""), 3500);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao lançar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="cartao p-4 sm:p-6 space-y-5">
        {/* Saiu / Entrou */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          {(["despesa", "receita"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTipo(t);
                setCategoria(null);
              }}
              className={`rounded-lg py-3 text-base font-semibold transition ${
                tipo === t
                  ? t === "despesa"
                    ? "bg-white text-red-600 shadow-sm"
                    : "bg-white text-emerald-600 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              {t === "despesa" ? "Saiu dinheiro" : "Entrou dinheiro"}
            </button>
          ))}
        </div>

        {/* Valor */}
        <div>
          <p className="rotulo">Valor (R$)</p>
          <input
            inputMode="numeric"
            placeholder="0,00"
            value={valor}
            onChange={(e) => setValor(mascaraValor(e.target.value))}
            className={`w-full rounded-xl border-2 bg-white py-4 text-center font-outfit text-4xl font-bold outline-none transition placeholder:text-slate-300 focus:border-[#2B7DE9] ${
              tipo === "despesa" ? "border-slate-200 text-red-600" : "border-slate-200 text-emerald-600"
            }`}
          />
        </div>

        {/* Categoria */}
        <div>
          <p className="rotulo">Categoria</p>
          <div className="flex flex-wrap gap-2">
            {catsVisiveis.map((c) => (
              <Chip key={c.id} ativo={catSelecionada === c.id} onClick={() => setCategoria(c.id)}>
                {c.nome}
              </Chip>
            ))}
            {categorias.length > LIMITE && (
              <button type="button" onClick={() => setTodasCats(!todasCats)} className="chip border-dashed text-[#2B7DE9]">
                {todasCats ? "Menos" : `Mais categorias (${categorias.length - LIMITE})`}
              </button>
            )}
          </div>
        </div>

        {/* De quem */}
        <div>
          <p className="rotulo">De quem é</p>
          <div className="flex flex-wrap gap-2">
            <Chip ativo={deQuem === "empresa"} onClick={() => setDeQuem("empresa")}>
              Empresa
            </Chip>
            {pessoas.map((p) => (
              <Chip key={p.id} ativo={deQuem === String(p.id)} onClick={() => setDeQuem(String(p.id))}>
                Pessoal – {p.nome}
              </Chip>
            ))}
          </div>
        </div>

        {/* Quem lançou */}
        <div>
          <p className="rotulo">Quem está lançando</p>
          <div className="flex flex-wrap gap-2">
            {pessoas.map((p) => (
              <Chip key={p.id} ativo={quemLancou === String(p.id)} onClick={() => setQuemLancou(String(p.id))}>
                {p.nome}
              </Chip>
            ))}
          </div>
        </div>

        {/* Como pagou */}
        <div>
          <p className="rotulo">{tipo === "despesa" ? "Como pagou (opcional)" : "Como recebeu (opcional)"}</p>
          <div className="flex flex-wrap gap-2">
            {FORMAS.map((f) => (
              <Chip key={f} ativo={forma === f} onClick={() => setForma(forma === f ? "" : f)}>
                {f}
              </Chip>
            ))}
          </div>
        </div>

        {/* Situação */}
        <div>
          <p className="rotulo">Situação</p>
          <div className="flex flex-wrap gap-2">
            <Chip ativo={pago} onClick={() => setPago(true)}>
              {tipo === "despesa" ? "Já paguei" : "Já recebi"}
            </Chip>
            <Chip ativo={!pago} onClick={() => setPago(false)}>
              {tipo === "despesa" ? "Ainda vou pagar" : "Ainda vou receber"}
            </Chip>
          </div>
        </div>

        <div className="grid grid-cols-[1fr_auto] gap-3">
          <label>
            <span className="rotulo">Descrição (opcional)</span>
            <input
              className="campo py-3"
              placeholder={tipo === "despesa" ? "Ex.: cobre e gás" : "Ex.: instalação cliente Ana"}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
            />
          </label>
          <label>
            <span className="rotulo">Data</span>
            <input type="date" className="campo py-3 w-[150px]" value={data} onChange={(e) => setData(e.target.value)} />
          </label>
        </div>

        {erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
        {ok && (
          <p className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-700">
            <Check size={16} /> {ok}
          </p>
        )}

        <button
          type="button"
          onClick={lancar}
          disabled={salvando}
          className={`flex w-full items-center justify-center gap-2 rounded-xl py-4 text-lg font-bold text-white shadow-lg transition active:scale-[0.99] disabled:opacity-60 ${
            tipo === "despesa" ? "bg-[#2B7DE9] shadow-blue-500/20" : "bg-emerald-600 shadow-emerald-500/20"
          }`}
        >
          {salvando && <Loader2 size={20} className="animate-spin" />}
          {tipo === "despesa" ? "Lançar saída" : "Lançar entrada"}
        </button>
      </div>

      {/* Últimos lançamentos */}
      <div className="cartao overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4 sm:px-6">
          <h3 className="font-outfit text-lg font-semibold text-slate-900">Últimos lançamentos</h3>
          <button onClick={onVerMes} className="text-sm font-medium text-[#2B7DE9]">
            Ver o mês
          </button>
        </div>
        {carregando && !dados.length ? (
          <Carregando />
        ) : !ultimos.length ? (
          <Vazio texto="Nenhum lançamento neste mês ainda." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {ultimos.map((l) => (
              <ItemLancamento key={l.id} l={l} onClick={() => setEditar(l)} />
            ))}
          </ul>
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

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`chip ${ativo ? "chip-ativo" : ""}`}>
      {children}
    </button>
  );
}

/** Linha de lançamento em formato de cartão (usada no celular). */
export function ItemLancamento({ l, onClick }: { l: Lancamento; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-slate-50 sm:px-6">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-900">{l.descricao}</p>
          <p className="truncate text-sm text-slate-500">
            {dataBR(l.data).slice(0, 5)} · {nomeCentro(l)}
            {l.categoria_nome ? ` · ${l.categoria_nome}` : ""}
          </p>
          {l.status === "pendente" && (
            <span className="mt-1 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
              Pendente
            </span>
          )}
        </div>
        <span className={`shrink-0 font-outfit font-bold ${l.tipo === "receita" ? "text-emerald-600" : "text-red-600"}`}>
          {l.tipo === "receita" ? "+ " : "– "}
          {dinheiro(l.valor)}
        </span>
      </button>
    </li>
  );
}
