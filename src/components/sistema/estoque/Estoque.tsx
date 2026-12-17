"use client";

import { useSessao } from "../sessao";
import { Cabecalho } from "../ui";
import { useCallback, useEffect, useState } from "react";
import BotaoExcluir from "../BotaoExcluir";
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, Loader2, Package, Pencil, Plus, Search } from "lucide-react";
import { dataBR, dinheiro, hojeISO, mascaraDeNumero, mascaraValor, valorDaMascara } from "@/lib/sistema/formato";
import { Carregando, Chip, ErroApi, Modal, SemBanco, Vazio, api, lerQuemLancou, salvarQuemLancou } from "../financeiro/comum";
import { usePessoas } from "../usePessoas";
import { Kits } from "./Materiais";

export interface ItemEstoque {
  id: number;
  nome: string;
  unidade: string;
  quantidade: number;
  minimo: number;
  custo_unit: number;
  preco_venda: number;
  ativo: boolean;
}

const UNIDADES = ["un", "kg", "m", "l", "rolo", "cx"];
const SUGESTOES = ["Gás R410A", "Gás R32", "Gás R22", "Tubo de cobre 1/4", "Tubo de cobre 3/8", "Tubo de cobre 1/2", "Isolamento térmico", "Fita PVC", "Suporte condensadora", "Capacitor 35µF", "Mangueira de dreno", "Cabo PP 3x2,5"];
const qtdTxt = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

export function useEstoque(versao = 0) {
  const [itens, setItens] = useState<ItemEstoque[] | null>(null);
  const [erro, setErro] = useState<ErroApi | null>(null);
  useEffect(() => {
    api<{ itens: ItemEstoque[] }>("/api/sis/estoque")
      .then((j) => setItens(j.itens))
      .catch((e) => setErro(e instanceof ErroApi ? e : new ErroApi("Erro inesperado.", 500)));
  }, [versao]);
  return { itens, erro };
}

export default function Estoque() {
  const [versao, setVersao] = useState(0);
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);
  const { itens, erro } = useEstoque(versao);
  const [busca, setBusca] = useState("");
  const [form, setForm] = useState<ItemEstoque | "novo" | null>(null);
  const [mov, setMov] = useState<{ item: ItemEstoque; tipo: "entrada" | "saida" | "ajuste" } | null>(null);
  const [historico, setHistorico] = useState<ItemEstoque | null>(null);
  const [aba, setAba] = useState<"itens" | "kits">("itens");

  const lista = (itens ?? []).filter((i) => i.nome.toLowerCase().includes(busca.toLowerCase()));
  const baixos = lista.filter((i) => i.ativo && i.minimo > 0 && i.quantidade <= i.minimo);
  const valorTotal = (itens ?? []).filter((i) => i.ativo).reduce((a, i) => a + Math.max(0, i.quantidade) * i.custo_unit, 0);

  return (
    <div className="space-y-4">
      <Cabecalho
        titulo="Estoque"
        descricao={itens ? `Valor guardado, pelo custo: ${dinheiro(valorTotal)}` : "Peças e materiais, com entradas e saídas."}
        acoes={
          <button onClick={() => setForm("novo")} className="btn-primario">
            <Plus size={16} /> Novo item
          </button>
        }
      />

      <div className="flex gap-2">
        <Chip ativo={aba === "itens"} onClick={() => setAba("itens")}>
          Itens
        </Chip>
        <Chip ativo={aba === "kits"} onClick={() => setAba("kits")}>
          Kits de materiais
        </Chip>
      </div>

      {aba === "kits" ? (
        itens ? <Kits estoque={itens} /> : erro ? null : <Carregando />
      ) : (
      <>
      {baixos.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-alerta">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <span>
            <b>Acabando:</b> {baixos.map((i) => `${i.nome} (${qtdTxt(i.quantidade)} ${i.unidade})`).join(", ")}
          </span>
        </div>
      )}

      <div className="relative">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input className="campo py-3 pl-11" placeholder="Buscar item" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>

      {erro ? (
        erro.codigo === "SEM_BANCO" ? <SemBanco /> : <div className="cartao p-6 text-sm text-negativo">{erro.message}</div>
      ) : !itens ? (
        <Carregando />
      ) : lista.length === 0 ? (
        <div className="cartao">
          <Vazio texto="Nenhum item. Cadastre gás, cobre, suportes, capacitores… e dê entrada quando comprar." />
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {lista.map((i) => {
            const baixo = i.minimo > 0 && i.quantidade <= i.minimo;
            return (
              <li key={i.id} className={`cartao p-4 ${i.ativo ? "" : "opacity-50"}`}>
                <button onClick={() => setHistorico(i)} className="flex w-full items-start gap-3 text-left">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${baixo ? "bg-amber-50 text-amber-600" : "bg-marca-suave text-marca"}`}>
                    <Package size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-tinta">{i.nome}</span>
                    <span className="block text-xs text-slate-500">
                      custo {dinheiro(i.custo_unit)}/{i.unidade}
                      {i.preco_venda ? ` · venda ${dinheiro(i.preco_venda)}` : ""}
                    </span>
                  </span>
                  <span className={`shrink-0 text-right text-xl font-semibold ${baixo ? "text-amber-600" : i.quantidade < 0 ? "text-negativo" : "text-tinta"}`}>
                    {qtdTxt(i.quantidade)}
                    <span className="block text-xs font-normal text-slate-400">{i.unidade}</span>
                  </span>
                </button>
                <div className="mt-3 grid grid-cols-4 gap-1.5">
                  <button onClick={() => setMov({ item: i, tipo: "entrada" })} className="btn-secundario flex-col gap-0.5 px-1 py-1.5 text-[11px]">
                    <ArrowDownToLine size={15} /> Entrada
                  </button>
                  <button onClick={() => setMov({ item: i, tipo: "saida" })} className="btn-secundario flex-col gap-0.5 px-1 py-1.5 text-[11px]">
                    <ArrowUpFromLine size={15} /> Saída
                  </button>
                  <button onClick={() => setMov({ item: i, tipo: "ajuste" })} className="btn-secundario flex-col gap-0.5 px-1 py-1.5 text-[11px]">
                    <ClipboardCheck size={15} /> Contei
                  </button>
                  <button onClick={() => setForm(i)} className="btn-secundario flex-col gap-0.5 px-1 py-1.5 text-[11px]">
                    <Pencil size={15} /> Editar
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      </>
      )}

      {form && <FormItem item={form === "novo" ? null : form} onFechar={() => setForm(null)} onSalvo={() => { setForm(null); recarregar(); }} />}
      {mov && <FormMov item={mov.item} tipo={mov.tipo} onFechar={() => setMov(null)} onSalvo={() => { setMov(null); recarregar(); }} />}
      {historico && <Historico item={historico} onFechar={() => setHistorico(null)} />}
    </div>
  );
}

function FormItem({ item, onFechar, onSalvo }: { item: ItemEstoque | null; onFechar: () => void; onSalvo: () => void }) {
  const [f, setF] = useState(() => ({
    nome: item?.nome ?? "",
    unidade: item?.unidade ?? "un",
    minimo: item ? String(item.minimo).replace(".", ",") : "",
    custo: mascaraDeNumero(item?.custo_unit ?? null),
    venda: mascaraDeNumero(item?.preco_venda ?? null),
    quantidade: "",
    ativo: item?.ativo ?? true,
  }));
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setSalvando(true);
    const corpo = {
      nome: f.nome,
      unidade: f.unidade,
      minimo: Number(f.minimo.replace(",", ".")) || 0,
      custo_unit: valorDaMascara(f.custo),
      preco_venda: valorDaMascara(f.venda),
      quantidade: Number(f.quantidade.replace(",", ".")) || 0,
      ativo: f.ativo,
      lancado_por_id: Number(lerQuemLancou()) || null,
    };
    try {
      if (item) await api(`/api/sis/estoque/${item.id}`, { method: "PUT", body: JSON.stringify(corpo) });
      else await api("/api/sis/estoque", { method: "POST", body: JSON.stringify(corpo) });
      onSalvo();
    } catch (er) {
      setErro(er instanceof Error ? er.message : "Erro.");
      setSalvando(false);
    }
  }
  return (
    <Modal titulo={item ? "Editar item" : "Novo item"} onFechar={onFechar} largura="max-w-lg">
      <form onSubmit={salvar} className="space-y-4">
        <label className="block">
          <span className="rotulo">Nome</span>
          <input className="campo py-3" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} required />
          {!item && !f.nome && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SUGESTOES.map((s) => (
                <button key={s} type="button" onClick={() => setF({ ...f, nome: s, unidade: s.startsWith("Gás") ? "kg" : s.startsWith("Tubo") || s.startsWith("Isola") || s.startsWith("Mangueira") || s.startsWith("Cabo") ? "m" : "un" })} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
                  {s}
                </button>
              ))}
            </div>
          )}
        </label>
        <div>
          <span className="rotulo">Unidade</span>
          <div className="flex flex-wrap gap-2">
            {UNIDADES.map((u) => (
              <Chip key={u} ativo={f.unidade === u} onClick={() => setF({ ...f, unidade: u })}>
                {u}
              </Chip>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="rotulo">Custo por {f.unidade}</span>
            <input className="campo" inputMode="numeric" placeholder="0,00" value={f.custo} onChange={(e) => setF({ ...f, custo: mascaraValor(e.target.value) })} />
          </label>
          <label>
            <span className="rotulo">Preço de venda (opcional)</span>
            <input className="campo" inputMode="numeric" placeholder="0,00" value={f.venda} onChange={(e) => setF({ ...f, venda: mascaraValor(e.target.value) })} />
          </label>
          <label>
            <span className="rotulo">Avisar quando ficar com</span>
            <input className="campo" inputMode="decimal" placeholder="Ex.: 2" value={f.minimo} onChange={(e) => setF({ ...f, minimo: e.target.value })} />
          </label>
          {!item && (
            <label>
              <span className="rotulo">Quantidade que tem hoje</span>
              <input className="campo" inputMode="decimal" placeholder="0" value={f.quantidade} onChange={(e) => setF({ ...f, quantidade: e.target.value })} />
            </label>
          )}
        </div>
        {item && (
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} /> Item ativo
          </label>
        )}
        {erro && <p className="text-sm text-negativo">{erro}</p>}
        <button disabled={salvando} className="btn-primario w-full justify-center py-3.5 text-base">
          {salvando && <Loader2 size={18} className="animate-spin" />} Salvar
        </button>
        {item && (
          <BotaoExcluir
            url={`/api/sis/estoque/${item.id}`}
            rotulo="Excluir item do estoque"
            aviso="Apaga o item e o histórico de entradas e saídas dele. As compras lançadas continuam no Financeiro."
            onExcluido={onSalvo}
          />
        )}
      </form>
    </Modal>
  );
}

function FormMov({ item, tipo, onFechar, onSalvo }: { item: ItemEstoque; tipo: "entrada" | "saida" | "ajuste"; onFechar: () => void; onSalvo: () => void }) {
  const pessoas = usePessoas();
  const [qtd, setQtd] = useState("");
  const [custo, setCusto] = useState(mascaraDeNumero(item.custo_unit));
  const { admin } = useSessao();
  const [lancar, setLancar] = useState(admin);
  const [forma, setForma] = useState("Pix");
  const [data, setData] = useState(hojeISO());
  const [obs, setObs] = useState("");
  const [quem, setQuem] = useState(() => lerQuemLancou());
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const total = (Number(qtd.replace(",", ".")) || 0) * valorDaMascara(custo);
  const titulo = tipo === "entrada" ? `Entrada: ${item.nome}` : tipo === "saida" ? `Saída: ${item.nome}` : `Contagem: ${item.nome}`;

  async function salvar() {
    setErro("");
    setSalvando(true);
    try {
      await api(`/api/sis/estoque/${item.id}/mov`, {
        method: "POST",
        body: JSON.stringify({
          tipo,
          quantidade: Number(qtd.replace(",", ".")),
          contagem: Number(qtd.replace(",", ".")),
          custo_unit: valorDaMascara(custo),
          lancar_financeiro: lancar,
          forma_pagamento: forma,
          data,
          observacao: obs,
          lancado_por_id: Number(quem) || null,
        }),
      });
      salvarQuemLancou(quem);
      onSalvo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro.");
      setSalvando(false);
    }
  }

  return (
    <Modal titulo={titulo} onFechar={onFechar} largura="max-w-md">
      <div className="space-y-4">
        <p className="text-sm text-slate-500">
          Hoje: <b>{qtdTxt(item.quantidade)} {item.unidade}</b>
        </p>
        <label className="block">
          <span className="rotulo">{tipo === "ajuste" ? `Quantidade contada (${item.unidade})` : `Quantidade (${item.unidade})`}</span>
          <input className="campo py-3 text-center text-2xl font-semibold" inputMode="decimal" value={qtd} onChange={(e) => setQtd(e.target.value)} autoFocus />
        </label>
        {tipo === "entrada" && (
          <>
            <label className="block">
              <span className="rotulo">Custo por {item.unidade}</span>
              <input className="campo" inputMode="numeric" value={custo} onChange={(e) => setCusto(mascaraValor(e.target.value))} />
            </label>
            <label className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700" hidden={!admin}>
              <input type="checkbox" className="mt-0.5 h-5 w-5" checked={lancar} onChange={(e) => setLancar(e.target.checked)} />
              Lançar a compra ({dinheiro(total)}) como saída da empresa no Financeiro
            </label>
            {lancar && (
              <div className="flex flex-wrap gap-2">
                {["Pix", "Dinheiro", "Cartão de débito", "Cartão de crédito", "Boleto"].map((x) => (
                  <Chip key={x} ativo={forma === x} onClick={() => setForma(x)}>
                    {x}
                  </Chip>
                ))}
              </div>
            )}
          </>
        )}
        {tipo !== "ajuste" && (
          <label className="block">
            <span className="rotulo">Data</span>
            <input type="date" className="campo" value={data} onChange={(e) => setData(e.target.value)} />
          </label>
        )}
        {tipo === "saida" && (
          <label className="block">
            <span className="rotulo">Motivo (opcional)</span>
            <input className="campo" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: perda, uso interno" />
          </label>
        )}
        <div>
          <span className="rotulo">Quem está lançando</span>
          <div className="flex flex-wrap gap-2">
            {pessoas.filter((p) => p.ativo).map((p) => (
              <Chip key={p.id} ativo={quem === String(p.id)} onClick={() => setQuem(String(p.id))}>
                {p.nome}
              </Chip>
            ))}
          </div>
        </div>
        {erro && <p className="text-sm text-negativo">{erro}</p>}
        <button onClick={salvar} disabled={salvando} className="btn-primario w-full justify-center py-3.5 text-base">
          {salvando && <Loader2 size={18} className="animate-spin" />} Salvar
        </button>
        {tipo === "saida" && <p className="text-xs text-slate-500">Peças e materiais lançados no orçamento saem sozinhos quando ele é aprovado.</p>}
      </div>
    </Modal>
  );
}

function Historico({ item, onFechar }: { item: ItemEstoque; onFechar: () => void }) {
  const [movs, setMovs] = useState<Array<{ id: number; tipo: string; quantidade: number; custo_unit: number | null; ordem_id: number | null; data: string; lancado_por_nome: string | null; observacao: string | null }> | null>(null);
  useEffect(() => {
    api<{ movimentos: NonNullable<typeof movs> }>(`/api/sis/estoque/${item.id}`).then((j) => setMovs(j.movimentos));
  }, [item.id]);
  return (
    <Modal titulo={item.nome} onFechar={onFechar} largura="max-w-md">
      {!movs ? (
        <Carregando />
      ) : !movs.length ? (
        <Vazio texto="Sem movimentos." />
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {movs.map((m) => (
            <li key={m.id} className="flex justify-between gap-3 py-2">
              <span>
                <span className="font-medium text-slate-800">
                  {m.tipo === "entrada" ? "Entrada" : m.tipo === "saida" ? (m.ordem_id ? `Saída automática · OS #${m.ordem_id}` : "Saída") : "Ajuste"}
                </span>
                <span className="block text-xs text-slate-500">
                  {dataBR(m.data)}
                  {m.lancado_por_nome ? ` · ${m.lancado_por_nome}` : ""}
                  {m.observacao && !m.ordem_id ? ` · ${m.observacao}` : ""}
                </span>
              </span>
              <span className={`shrink-0 font-semibold ${m.tipo === "saida" || m.quantidade < 0 ? "text-negativo" : "text-positivo"}`}>
                {m.tipo === "saida" ? "–" : m.quantidade < 0 ? "" : "+"}
                {qtdTxt(m.quantidade)} {item.unidade}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
