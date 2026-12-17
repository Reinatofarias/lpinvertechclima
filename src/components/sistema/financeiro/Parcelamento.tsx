"use client";

import { useEffect, useState } from "react";
import { CreditCard } from "lucide-react";
import type { Lancamento } from "@/lib/sistema/tipos";
import { dataBR, dinheiro } from "@/lib/sistema/formato";
import { PARCELAS_MAX, PARCELAS_MIN, preverParcelas } from "@/lib/sistema/parcelamento";
import { Chip, api } from "./comum";

// Compra parcelada no cartão: campos do formulário, prévia das parcelas e lista das parcelas de uma compra.

const OPCOES_PARCELAS = Array.from({ length: PARCELAS_MAX - PARCELAS_MIN + 1 }, (_, i) => i + PARCELAS_MIN);
const DIAS = Array.from({ length: 31 }, (_, i) => i + 1);

export type MudancaParcelamento = Partial<{
  parcelado: boolean;
  parcelas: string;
  fatura_fechamento: string;
  fatura_vencimento: string;
}>;

/** "À vista / Parcelada", número de parcelas, dias da fatura e prévia em tempo real. */
export function CamposParcelamento({
  total,
  dataCompra,
  parcelado,
  parcelas,
  fechamento,
  vencimento,
  onChange,
  compacto = false,
}: {
  total: number;
  dataCompra: string;
  parcelado: boolean;
  parcelas: string;
  fechamento: string;
  vencimento: string;
  onChange: (m: MudancaParcelamento) => void;
  compacto?: boolean;
}) {
  const n = Number(parcelas);
  const nOk = Number.isInteger(n) && n >= PARCELAS_MIN && n <= PARCELAS_MAX;
  const dataOk = /^\d{4}-\d{2}-\d{2}$/.test(dataCompra);
  const previa =
    parcelado && nOk && dataOk && total > 0 && Math.round(total * 100) >= n
      ? preverParcelas(total, n, dataCompra, Number(fechamento) || 1, Number(vencimento) || 1)
      : [];
  const iguais = previa.length > 1 && previa[0].valor === previa[1].valor;

  return (
    <div className="rounded-xl border border-slate-200 p-3 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-tinta">
          <CreditCard size={16} /> Cartão de crédito
        </span>
        <div className="ml-auto flex gap-2" role="radiogroup" aria-label="Parcelamento">
          <Chip ativo={!parcelado} onClick={() => onChange({ parcelado: false })}>
            À vista
          </Chip>
          <Chip ativo={parcelado} onClick={() => onChange({ parcelado: true })}>
            Parcelada
          </Chip>
        </div>
      </div>

      {parcelado && (
        <>
          <div className={`grid gap-3 ${compacto ? "grid-cols-3" : "grid-cols-3 sm:max-w-md"}`}>
            <label>
              <span className="rotulo">Parcelas</span>
              <select className="campo" value={parcelas} onChange={(e) => onChange({ parcelas: e.target.value })} required>
                {OPCOES_PARCELAS.map((x) => (
                  <option key={x} value={x}>
                    {x}x
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="rotulo">Fecha dia</span>
              <select className="campo" value={fechamento} onChange={(e) => onChange({ fatura_fechamento: e.target.value })}>
                {DIAS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="rotulo">Vence dia</span>
              <select className="campo" value={vencimento} onChange={(e) => onChange({ fatura_vencimento: e.target.value })}>
                {DIAS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {previa.length === 0 ? (
            <p className="text-xs text-slate-500">Digite o valor total da compra para ver as parcelas.</p>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-slate-700">
                <span className="font-semibold">
                  {n}x de {dinheiro(previa[previa.length - 1].valor)}
                </span>
                {!iguais && <> (1ª de {dinheiro(previa[0].valor)}, com o ajuste dos centavos)</>}
                {" · total "}
                {dinheiro(total)}
              </p>
              <ul className="max-h-40 overflow-y-auto rounded-lg bg-slate-50 text-xs divide-y divide-slate-100">
                {previa.map((p) => (
                  <li key={p.num} className="flex justify-between px-3 py-1.5">
                    <span className="text-slate-600">
                      {p.num}/{p.total} · fatura de {dataBR(p.vencimento)}
                    </span>
                    <span className="font-medium text-slate-800">{dinheiro(p.valor)}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-slate-500">
                Cada parcela entra como &ldquo;A pagar&rdquo; no vencimento da fatura. Compra no dia do fechamento ou depois cai na fatura seguinte.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Etiqueta "Parcela 2/10" usada nas listas. */
export function EtiquetaParcela({ l }: { l: Pick<Lancamento, "parcela_num" | "parcela_total"> }) {
  if (!l.parcela_num || !l.parcela_total) return null;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">
      <CreditCard size={12} /> Parcela {l.parcela_num}/{l.parcela_total}
    </span>
  );
}

/** Ao abrir uma parcela: dados da compra e todas as parcelas do mesmo grupo. */
export function ParcelasDaCompra({ lancamento }: { lancamento: Lancamento }) {
  const [parcelas, setParcelas] = useState<Lancamento[] | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let vivo = true;
    api<{ lancamentos: Lancamento[] }>(`/api/fin/lancamentos?parcelamento=${lancamento.parcelamento_id}`)
      .then((r) => vivo && setParcelas([...r.lancamentos].sort((a, b) => (a.parcela_num ?? 0) - (b.parcela_num ?? 0))))
      .catch((e) => vivo && setErro(e instanceof Error ? e.message : "Erro ao carregar as parcelas."));
    return () => {
      vivo = false;
    };
  }, [lancamento.parcelamento_id]);

  const pagas = parcelas?.filter((p) => p.status === "pago").length ?? 0;

  return (
    <div className="rounded-xl border border-sky-100 bg-sky-50/40 p-3 sm:p-4 space-y-2">
      <p className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
        <EtiquetaParcela l={lancamento} />
        <span>
          Compra de {dinheiro(lancamento.compra_valor ?? 0)}
          {lancamento.compra_data ? ` em ${dataBR(lancamento.compra_data)}` : ""}, em {lancamento.parcela_total}x
          {parcelas ? ` · ${pagas} paga${pagas === 1 ? "" : "s"}` : ""}
        </span>
      </p>
      {erro && <p className="text-xs text-negativo">{erro}</p>}
      {parcelas && (
        <ul className="max-h-40 overflow-y-auto rounded-lg bg-white text-xs divide-y divide-slate-100">
          {parcelas.map((p) => (
            <li
              key={p.id}
              className={`flex justify-between gap-2 px-3 py-1.5 ${p.id === lancamento.id ? "bg-sky-50 font-semibold" : ""}`}
            >
              <span className="text-slate-600">
                {p.parcela_num}/{p.parcela_total} · {dataBR(p.vencimento ?? p.data)}
              </span>
              <span className="flex items-center gap-2">
                <span className={p.status === "pago" ? "text-positivo" : "text-alerta"}>
                  {p.status === "pago" ? "Paga" : "A pagar"}
                </span>
                <span className="font-medium text-slate-800">{dinheiro(p.valor)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-500">Alterações aqui valem só para esta parcela. Para apagar a compra inteira, use Excluir.</p>
    </div>
  );
}
