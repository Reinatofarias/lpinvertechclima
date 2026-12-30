"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import type { AcertoItem, AcertoTecnico } from "@/lib/sistema/acertos";
import { dataBR, dinheiro, hojeISO, mascaraDeNumero, mascaraValor, valorDaMascara } from "@/lib/sistema/formato";
import { Chip, Modal, api, lerQuemLancou, salvarQuemLancou } from "../financeiro/comum";
import { usePessoas } from "../usePessoas";

const FORMAS = ["Pix", "Dinheiro", "Transferência", "Outro"];

/** Conta da pessoa: comissão e salários menos vales, pagamentos e retiradas, de todos os meses. */
export default function Acerto({ acerto: a, onMudou }: { acerto: AcertoTecnico; onMudou: () => void }) {
  const [modal, setModal] = useState<null | "vale" | "pagamento">(null);
  const [excluir, setExcluir] = useState<AcertoItem | null>(null);
  const deve = a.falta <= -0.01;

  return (
    <div className="border-t border-linha p-4">
      <dl className="space-y-1 text-sm">
        {[
          ...(a.comissao > 0 || !a.meses ? [["Comissão até hoje (todos os meses)", a.comissao]] : []),
          ...(a.meses ? [[`Salário (${a.meses} ${a.meses === 1 ? "mês" : "meses"}, contando este)`, a.salarios]] : []),
          ["Vales", -a.vales],
          ["Já pago", -a.pago],
          ...(a.gastos_retirada ? [["Retiradas (gastos pessoais no Financeiro)", -a.retiradas]] : []),
        ].map(([n, v]) => (
          <div key={n} className="flex justify-between gap-4 text-slate-600">
            <dt>{n}</dt>
            <dd className="valor">{dinheiro(Number(v) || 0)}</dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-4 border-t border-slate-100 pt-2 font-semibold text-tinta">
          <dt>{deve ? (a.gastos_retirada ? "Retirou a mais" : "Pegou a mais") : "Falta pagar"}</dt>
          <dd className={`valor text-lg ${deve ? "text-negativo" : ""}`}>{dinheiro(Math.abs(a.falta))}</dd>
        </div>
      </dl>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={() => setModal("vale")} className="btn-secundario min-h-11">
          Registrar vale
        </button>
        <button onClick={() => setModal("pagamento")} disabled={a.falta < 0.01} className="btn-primario min-h-11">
          Pagar
        </button>
      </div>

      {a.itens.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 text-sm">
          {a.itens.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="text-tinta">
                  {i.tipo === "vale" ? "Vale" : "Pagamento"}
                  {i.descricao && ` · ${i.descricao}`}
                </p>
                <p className="text-xs text-slate-500">
                  {dataBR(i.data)}
                  {!i.no_financeiro && " · fora do Financeiro"}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <span className="valor font-medium">{dinheiro(i.valor)}</span>
                <button onClick={() => setExcluir(i)} aria-label="Excluir" className="rounded-lg p-2.5 text-slate-400 hover:text-negativo">
                  <Trash2 size={15} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {modal && (
        <ModalAcerto
          tipo={modal}
          acerto={a}
          onFechar={() => setModal(null)}
          onMudou={onMudou}
          onSalvo={() => {
            setModal(null);
            onMudou();
          }}
        />
      )}
      {excluir && (
        <ModalExcluir
          item={excluir}
          onFechar={() => setExcluir(null)}
          onSalvo={() => {
            setExcluir(null);
            onMudou();
          }}
        />
      )}
    </div>
  );
}

function ModalAcerto({
  tipo,
  acerto: a,
  onFechar,
  onMudou,
  onSalvo,
}: {
  tipo: "vale" | "pagamento";
  acerto: AcertoTecnico;
  onFechar: () => void;
  onMudou: () => void;
  onSalvo: () => void;
}) {
  const pessoas = usePessoas();
  const vale = tipo === "vale";
  const [valor, setValor] = useState(vale ? "" : mascaraDeNumero(a.falta));
  const [data, setData] = useState(hojeISO());
  const [descricao, setDescricao] = useState("");
  const [forma, setForma] = useState("Pix");
  const [quem, setQuem] = useState(() => lerQuemLancou());
  const [financeiro, setFinanceiro] = useState(true);
  const [ocupado, setOcupado] = useState<null | "novo" | number>(null);
  const [erro, setErro] = useState("");

  async function enviar(chave: "novo" | number, corpo: Record<string, unknown>, depois: () => void) {
    setErro("");
    setOcupado(chave);
    try {
      await api("/api/sis/acertos", { method: "POST", body: JSON.stringify({ pessoa_id: a.id, ...corpo }) });
      depois();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao salvar.");
    } finally {
      setOcupado(null);
    }
  }

  return (
    <Modal titulo={vale ? `Vale: ${a.nome}` : `Pagar: ${a.nome}`} onFechar={onFechar} largura="max-w-md">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          enviar(
            "novo",
            { tipo, valor: valorDaMascara(valor), data, descricao, forma_pagamento: forma, lancado_por_id: Number(quem) || null, financeiro },
            () => {
              if (quem) salvarQuemLancou(quem);
              onSalvo();
            },
          );
        }}
        className="space-y-4"
      >
        {vale && !a.gastos_retirada && a.gastos.length > 0 && (
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-sm font-medium text-tinta">Gastos de {a.nome} que já estão no Financeiro</p>
            <p className="text-xs text-slate-500">Se algum foi vale, marque aqui. Ele é descontado sem lançar o gasto de novo.</p>
            <ul className="mt-1 max-h-52 divide-y divide-slate-200 overflow-y-auto text-sm">
              {a.gastos.map((g) => (
                <li key={g.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate">{g.descricao}</span>
                    <span className="text-xs text-slate-500">
                      {dataBR(g.data)} · {dinheiro(g.valor)}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={ocupado !== null}
                    onClick={() => enviar(g.id, { lancamento_id: g.id }, onMudou)}
                    className="btn-secundario min-h-9 shrink-0 px-3 text-sm"
                  >
                    {ocupado === g.id && <Loader2 size={14} className="animate-spin" />} Foi vale
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="rotulo">{vale ? "Valor do vale" : "Valor pago"}</span>
            <input className="campo" inputMode="numeric" placeholder="0,00" value={valor} onChange={(e) => setValor(mascaraValor(e.target.value))} />
          </label>
          <label className="block">
            <span className="rotulo">Data</span>
            <input type="date" className="campo" value={data} onChange={(e) => setData(e.target.value)} />
          </label>
        </div>
        <label className="block">
          <span className="rotulo">Observação (opcional)</span>
          <input className="campo" maxLength={120} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={financeiro} onChange={(e) => setFinanceiro(e.target.checked)} />
          <span>
            Lançar a saída no Financeiro
            <span className="block text-xs text-slate-500">Desmarque se esse dinheiro já foi lançado lá, para não contar duas vezes.</span>
          </span>
        </label>
        {financeiro && (
          <>
            <div>
              <span className="rotulo">Forma de pagamento</span>
              <div className="flex flex-wrap gap-2">
                {FORMAS.map((f) => (
                  <Chip key={f} ativo={forma === f} onClick={() => setForma(f)}>
                    {f}
                  </Chip>
                ))}
              </div>
            </div>
            <div>
              <span className="rotulo">Quem está registrando</span>
              <div className="flex flex-wrap gap-2">
                {pessoas
                  .filter((p) => p.ativo)
                  .map((p) => (
                    <Chip key={p.id} ativo={quem === String(p.id)} onClick={() => setQuem(String(p.id))}>
                      {p.nome}
                    </Chip>
                  ))}
              </div>
            </div>
          </>
        )}
        {erro && <p className="text-sm text-negativo">{erro}</p>}
        <button disabled={ocupado !== null} className="btn-primario min-h-12 w-full">
          {ocupado === "novo" && <Loader2 size={16} className="animate-spin" />} {vale ? "Salvar vale" : "Registrar pagamento"}
        </button>
      </form>
    </Modal>
  );
}

function ModalExcluir({ item, onFechar, onSalvo }: { item: AcertoItem; onFechar: () => void; onSalvo: () => void }) {
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  async function excluir() {
    setSalvando(true);
    try {
      await api(`/api/sis/acertos/${item.id}`, { method: "DELETE" });
      onSalvo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao excluir.");
      setSalvando(false);
    }
  }
  return (
    <Modal titulo={item.tipo === "vale" ? "Excluir vale" : "Excluir pagamento"} onFechar={onFechar} largura="max-w-sm">
      <div className="space-y-4 text-sm">
        <p>
          {dinheiro(item.valor)} de {dataBR(item.data)} deixa de ser descontado do que falta pagar. Se a saída foi criada por aqui, ela também sai do Financeiro.
        </p>
        {erro && <p className="text-negativo">{erro}</p>}
        <button onClick={excluir} disabled={salvando} className="btn-primario min-h-12 w-full">
          {salvando && <Loader2 size={16} className="animate-spin" />} Excluir
        </button>
      </div>
    </Modal>
  );
}
