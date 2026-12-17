"use client";

import { useMemo, useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, Loader2, Trash2 } from "lucide-react";
import { FORMAS_PAGAMENTO, type Lancamento } from "@/lib/sistema/tipos";
import { hojeISO, valorDaMascara } from "@/lib/sistema/formato";
import { ehCredito, lerDiasFatura, salvarDiasFatura } from "@/lib/sistema/parcelamento";
import { Modal, api, type Cadastros } from "./comum";
import { CamposParcelamento, ParcelasDaCompra } from "./Parcelamento";

const QUEM_LANCOU_KEY = "invertech_quem_lancou";

function quemLancouSalvo(): string {
  try {
    return localStorage.getItem(QUEM_LANCOU_KEY) ?? "";
  } catch {
    return "";
  }
}

export default function FormLancamento({
  cadastros,
  lancamento,
  tipoInicial = "despesa",
  onFechar,
  onSalvo,
}: {
  cadastros: Cadastros;
  lancamento?: Lancamento | null;
  tipoInicial?: "receita" | "despesa";
  onFechar: () => void;
  onSalvo: () => void;
}) {
  const editando = Boolean(lancamento);
  const pessoasAtivas = cadastros.pessoas.filter((p) => p.ativo || p.id === lancamento?.pessoa_id || p.id === lancamento?.lancado_por_id);

  const [f, setF] = useState(() => ({
    tipo: lancamento?.tipo ?? tipoInicial,
    descricao: lancamento?.descricao ?? "",
    valor: lancamento ? String(lancamento.valor).replace(".", ",") : "",
    data: lancamento?.data ?? hojeISO(),
    vencimento: lancamento?.vencimento ?? "",
    status: lancamento?.status ?? "pago",
    centro: lancamento?.centro ?? "empresa",
    pessoa_id: lancamento?.pessoa_id ? String(lancamento.pessoa_id) : "",
    categoria_id: lancamento?.categoria_id ? String(lancamento.categoria_id) : "",
    forma_pagamento: lancamento?.forma_pagamento ?? "Pix",
    lancado_por_id: lancamento?.lancado_por_id ? String(lancamento.lancado_por_id) : quemLancouSalvo(),
    observacao: lancamento?.observacao ?? "",
    repetir: "1",
    parcelado: false,
    parcelas: "2",
    ...(() => {
      const d = lerDiasFatura(lancamento?.centro === "pessoal" ? String(lancamento.pessoa_id) : "empresa");
      return { fatura_fechamento: d.fechamento, fatura_vencimento: d.vencimento };
    })(),
  }));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((x) => ({ ...x, [k]: e.target.value }));

  // Dias da fatura lembrados para o dono do gasto (cada pessoa tem o seu cartão)
  const dono = f.centro === "pessoal" ? f.pessoa_id || "pessoal" : "empresa";
  const diasDe = (d: string) => {
    const x = lerDiasFatura(d);
    return { fatura_fechamento: x.fechamento, fatura_vencimento: x.vencimento };
  };

  const podeParcelar = !editando && f.tipo === "despesa" && ehCredito(f.forma_pagamento);
  const parcelado = podeParcelar && f.parcelado;

  const categorias = useMemo(
    () => cadastros.categorias.filter((c) => c.tipo === f.tipo && (c.ativo || String(c.id) === f.categoria_id)),
    [cadastros.categorias, f.tipo, f.categoria_id],
  );

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setSalvando(true);
    try {
      const corpo = { ...f, parcelado, valor: f.valor.replace(/\./g, "").replace(",", ".") };
      if (editando) {
        await api(`/api/fin/lancamentos/${lancamento!.id}`, { method: "PUT", body: JSON.stringify(corpo) });
      } else {
        await api(`/api/fin/lancamentos`, { method: "POST", body: JSON.stringify(corpo) });
      }
      try {
        localStorage.setItem(QUEM_LANCOU_KEY, f.lancado_por_id);
      } catch {}
      if (parcelado) salvarDiasFatura(dono, f.fatura_fechamento, f.fatura_vencimento);
      onSalvo();
    } catch (er) {
      setErro(er instanceof Error ? er.message : "Erro ao salvar.");
      setSalvando(false);
    }
  }

  async function excluir(todas = false) {
    setSalvando(true);
    try {
      await api(`/api/fin/lancamentos/${lancamento!.id}${todas ? "?todas=1" : ""}`, { method: "DELETE" });
      onSalvo();
    } catch (er) {
      setErro(er instanceof Error ? er.message : "Erro ao excluir.");
      setSalvando(false);
    }
  }

  const entrada = f.tipo === "receita";

  return (
    <Modal titulo={editando ? "Editar lançamento" : "Novo lançamento"} onFechar={onFechar}>
      <form onSubmit={salvar} className="space-y-4">
        {/* Entrada / saída */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setF((x) => ({ ...x, tipo: "despesa", categoria_id: "" }))}
            className={`flex items-center justify-center gap-2 rounded-xl border-2 py-2.5 text-sm font-semibold transition ${
              !entrada ? "border-red-500 bg-red-50 text-negativo" : "border-slate-200 text-slate-500"
            }`}
          >
            <ArrowDownCircle size={18} /> Saída (gasto)
          </button>
          <button
            type="button"
            onClick={() => setF((x) => ({ ...x, tipo: "receita", categoria_id: "" }))}
            className={`flex items-center justify-center gap-2 rounded-xl border-2 py-2.5 text-sm font-semibold transition ${
              entrada ? "border-emerald-500 bg-emerald-50 text-positivo" : "border-slate-200 text-slate-500"
            }`}
          >
            <ArrowUpCircle size={18} /> Entrada (receita)
          </button>
        </div>

        {/* De quem é */}
        <div>
          <span className="rotulo">De quem é</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setF((x) => ({ ...x, centro: "empresa", pessoa_id: "", ...diasDe("empresa") }))}
              className={`rounded-lg border px-3 py-2 text-sm font-medium ${
                f.centro === "empresa" ? "border-marca bg-marca-suave text-marca-tinta" : "border-slate-300 text-slate-600"
              }`}
            >
              Empresa
            </button>
            {pessoasAtivas.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setF((x) => ({ ...x, centro: "pessoal", pessoa_id: String(p.id), ...diasDe(String(p.id)) }))}
                className={`rounded-lg border px-3 py-2 text-sm font-medium ${
                  f.centro === "pessoal" && f.pessoa_id === String(p.id)
                    ? "border-marca bg-marca-suave text-marca-tinta"
                    : "border-slate-300 text-slate-600"
                }`}
              >
                Pessoal – {p.nome}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="sm:col-span-2">
            <span className="rotulo">Descrição</span>
            <input className="campo" value={f.descricao} onChange={set("descricao")} placeholder="Ex.: Compra de cobre e gás" required />
          </label>
          <label>
            <span className="rotulo">Valor (R$)</span>
            <input className="campo" inputMode="decimal" value={f.valor} onChange={set("valor")} placeholder="0,00" required />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <label>
            <span className="rotulo">Data</span>
            <input className="campo" type="date" value={f.data} onChange={set("data")} required />
          </label>
          {parcelado ? (
            <p className="sm:col-span-2 self-end pb-2 text-xs text-slate-500">
              {"Data da compra. Cada parcela entra como \u201cA pagar\u201d no vencimento da fatura em que cai."}
            </p>
          ) : (
            <>
              <label>
                <span className="rotulo">Situação</span>
                <select className="campo" value={f.status} onChange={set("status")}>
                  <option value="pago">{entrada ? "Recebido" : "Pago"}</option>
                  <option value="pendente">{entrada ? "A receber" : "A pagar"}</option>
                </select>
              </label>
              <label>
                <span className="rotulo">Vencimento (opcional)</span>
                <input className="campo" type="date" value={f.vencimento} onChange={set("vencimento")} />
              </label>
            </>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <label>
            <span className="rotulo">Categoria</span>
            <select className="campo" value={f.categoria_id} onChange={set("categoria_id")}>
              <option value="">Sem categoria</option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="rotulo">Forma de pagamento</span>
            <select className="campo" value={f.forma_pagamento} onChange={set("forma_pagamento")}>
              {/* formas do lançamento rápido ("Crédito", "Débito"…) também aparecem ao editar */}
              {(FORMAS_PAGAMENTO.includes(f.forma_pagamento) || !f.forma_pagamento
                ? FORMAS_PAGAMENTO
                : [f.forma_pagamento, ...FORMAS_PAGAMENTO]
              ).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="rotulo">Quem está lançando</span>
            <select className="campo" value={f.lancado_por_id} onChange={set("lancado_por_id")} required>
              <option value="">Escolha…</option>
              {pessoasAtivas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block">
          <span className="rotulo">Observação (opcional)</span>
          <textarea className="campo min-h-[64px]" value={f.observacao} onChange={set("observacao")} />
        </label>

        {podeParcelar && (
          <CamposParcelamento
            total={valorDaMascara(f.valor)}
            dataCompra={f.data}
            parcelado={f.parcelado}
            parcelas={f.parcelas}
            fechamento={f.fatura_fechamento}
            vencimento={f.fatura_vencimento}
            onChange={(m) => setF((x) => ({ ...x, ...m }))}
          />
        )}

        {editando && lancamento?.parcelamento_id && (
          <ParcelasDaCompra lancamento={lancamento} />
        )}

        {!editando && !parcelado && (
          <label className="block max-w-xs">
            <span className="rotulo">Repetir por quantos meses</span>
            <select className="campo" value={f.repetir} onChange={set("repetir")}>
              <option value="1">Não repetir</option>
              {[2, 3, 4, 5, 6, 10, 12, 18, 24].map((n) => (
                <option key={n} value={n}>
                  {n} meses (conta fixa)
                </option>
              ))}
            </select>
            {f.repetir !== "1" && (
              <span className="mt-1 block text-xs text-slate-500">
                Cria um lançamento por mês. Os meses seguintes ficam como pendentes.
              </span>
            )}
          </label>
        )}

        {erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-negativo">{erro}</p>}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div>
            {editando &&
              (confirmarExclusao ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-slate-600">Excluir de vez?</span>
                  <button type="button" onClick={() => excluir()} disabled={salvando} className="btn-perigo">
                    {lancamento?.parcelamento_id ? "Só esta parcela" : "Sim, excluir"}
                  </button>
                  {lancamento?.parcelamento_id && (
                    <button type="button" onClick={() => excluir(true)} disabled={salvando} className="btn-perigo">
                      Todas as {lancamento.parcela_total} parcelas
                    </button>
                  )}
                  <button type="button" onClick={() => setConfirmarExclusao(false)} className="btn-secundario">
                    Não
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmarExclusao(true)} className="btn text-negativo hover:bg-red-50">
                  <Trash2 size={16} /> Excluir
                </button>
              ))}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onFechar} className="btn-secundario">
              Cancelar
            </button>
            <button type="submit" disabled={salvando} className="btn-primario">
              {salvando && <Loader2 size={16} className="animate-spin" />}
              {editando ? "Salvar alterações" : parcelado ? `Lançar ${f.parcelas || ""}x` : "Lançar"}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
