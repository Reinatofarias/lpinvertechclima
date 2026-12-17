"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ChevronRight, Layers, Loader2, Plus, Trash2 } from "lucide-react";
import { TIPOS_SERVICO } from "@/lib/sistema/ordens";
import { MOMENTOS_BAIXA, type Kit, type MomentoBaixa } from "@/lib/sistema/materiais";
import BotaoExcluir from "../BotaoExcluir";
import { useSessao } from "../sessao";
import { Carregando, Chip, Modal, Vazio, api } from "../financeiro/comum";
import type { ItemEstoque } from "./Estoque";

export const qtdTxt = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
export const lerQtd = (s: string) => Number(String(s).replace(/\s/g, "").replace(",", ".")) || 0;
export const qtdCampo = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");

export function useKits(versao = 0) {
  const [kits, setKits] = useState<Kit[] | null>(null);
  useEffect(() => {
    api<{ kits: Kit[] }>("/api/sis/kits")
      .then((j) => setKits(j.kits))
      .catch(() => setKits([]));
  }, [versao]);
  return kits;
}

/** Linha em edição: item do estoque, quantidade em texto e (nos kits) se multiplica pelos aparelhos. */
export interface LinhaMaterial {
  item_id: number;
  qtd: string;
  por_aparelho?: boolean;
}

/** Lista editável de materiais do estoque (no orçamento e nos kits). */
export function EditorMateriais({
  linhas,
  onMudar,
  estoque,
  modoKit = false,
  saidaJaFeita,
}: {
  linhas: LinhaMaterial[];
  onMudar: (l: LinhaMaterial[]) => void;
  estoque: ItemEstoque[];
  /** nos kits aparece "por aparelho / por serviço" no lugar do saldo */
  modoKit?: boolean;
  /** OS que já tirou do estoque: o saldo mostrado já tem a saída desta OS */
  saidaJaFeita?: Map<number, number>;
}) {
  const [escolher, setEscolher] = useState(false);
  const [busca, setBusca] = useState("");
  const porId = new Map(estoque.map((i) => [i.id, i]));
  const livres = estoque.filter((i) => i.ativo && !linhas.some((l) => l.item_id === i.id) && i.nome.toLowerCase().includes(busca.toLowerCase()));
  const set = (k: number, p: Partial<LinhaMaterial>) => onMudar(linhas.map((l, n) => (n === k ? { ...l, ...p } : l)));

  return (
    <div className="space-y-2">
      {linhas.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {linhas.map((l, k) => {
            const it = porId.get(l.item_id);
            const disponivel = it ? it.quantidade + (saidaJaFeita?.get(l.item_id) ?? 0) : 0;
            const falta = it && !modoKit && lerQtd(l.qtd) > disponivel;
            return (
              <li key={l.item_id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-800">{it?.nome ?? "Item apagado do estoque"}</span>
                  {it && !modoKit && (
                    <span className={`block text-xs ${falta ? "font-medium text-negativo" : "text-slate-400"}`}>
                      {falta ? <AlertTriangle size={12} className="-mt-0.5 mr-0.5 inline" /> : null}
                      tem {qtdTxt(disponivel)} {it.unidade}
                      {falta ? " · vai faltar" : ""}
                    </span>
                  )}
                </span>
                <input
                  className="campo w-20 py-1.5 text-center"
                  inputMode="decimal"
                  value={l.qtd}
                  onChange={(e) => set(k, { qtd: e.target.value })}
                  aria-label={`Quantidade de ${it?.nome ?? "item"}`}
                />
                <span className="w-8 text-xs text-slate-500">{it?.unidade}</span>
                <button type="button" onClick={() => onMudar(linhas.filter((_, n) => n !== k))} className="p-1.5 text-slate-300 hover:text-red-500" aria-label="Remover">
                  <Trash2 size={16} />
                </button>
                {modoKit && (
                  <div className="flex w-full gap-1.5">
                    <Chip ativo={!l.por_aparelho} onClick={() => set(k, { por_aparelho: false })}>
                      por serviço
                    </Chip>
                    <Chip ativo={Boolean(l.por_aparelho)} onClick={() => set(k, { por_aparelho: true })}>
                      por aparelho
                    </Chip>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" onClick={() => setEscolher(!escolher)} className="btn-secundario w-full justify-center">
        <Plus size={16} /> Material do estoque
      </button>
      {escolher && (
        <div className="space-y-2 rounded-xl border border-slate-200 p-2">
          <input className="campo" placeholder="Buscar (bucha, fita, parafuso…)" value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
          {!livres.length ? (
            <p className="p-2 text-sm text-slate-400">Nada encontrado. Cadastre o item em Estoque › Novo item.</p>
          ) : (
            <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto">
              {livres.map((x) => (
                <li key={x.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onMudar([...linhas, { item_id: x.id, qtd: "1", por_aparelho: false }]);
                      setBusca("");
                      setEscolher(false);
                    }}
                    className="flex w-full justify-between gap-2 px-2 py-2 text-left text-sm"
                  >
                    <span className="text-slate-800">{x.nome}</span>
                    <span className="shrink-0 text-xs text-slate-500">
                      tem {qtdTxt(x.quantidade)} {x.unidade}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/** Aba "Kits" do Estoque. */
export function Kits({ estoque }: { estoque: ItemEstoque[] }) {
  const { admin } = useSessao();
  const [versao, setVersao] = useState(0);
  const kits = useKits(versao);
  const [editar, setEditar] = useState<Kit | "novo" | null>(null);
  const porId = new Map(estoque.map((i) => [i.id, i]));

  if (!kits) return <Carregando />;
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-500">
        Kit é a lista de materiais de um serviço (ex.: <b>Instalação parede com parede</b>: buchas, parafusos, fita PVC…). No orçamento, um toque
        no kit carrega tudo e dá para ajustar. O cliente vê os materiais com a quantidade, sem preço, e o estoque sai sozinho.
      </p>
      {admin && <ConfigBaixa />}
      {admin && (
        <button onClick={() => setEditar("novo")} className="btn-primario">
          <Plus size={16} /> Novo kit
        </button>
      )}
      {!kits.length ? (
        <div className="cartao">
          <Vazio texto="Nenhum kit ainda. Crie o primeiro com os materiais de uma instalação." />
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {kits.map((k) => (
            <li key={k.id}>
              <button type="button" disabled={!admin} onClick={() => setEditar(k)} className="cartao flex w-full items-start gap-3 p-4 text-left disabled:cursor-default">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-marca-suave text-marca">
                  <Layers size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-tinta">{k.nome}</span>
                  <span className="block text-xs text-slate-500">
                    {k.tipo_servico ? `${k.tipo_servico}${k.padrao ? " · carrega sozinho" : ""}` : "Qualquer serviço"}
                  </span>
                  <span className="mt-1 block text-xs text-slate-600">
                    {k.itens
                      .map((i) => {
                        const it = porId.get(i.item_id);
                        return `${qtdTxt(i.qtd)} ${it?.unidade ?? ""} ${it?.nome ?? "?"}${i.por_aparelho ? " por aparelho" : ""}`;
                      })
                      .join(" · ")}
                  </span>
                </span>
                {admin && <ChevronRight size={18} className="mt-0.5 shrink-0 text-slate-300" />}
              </button>
            </li>
          ))}
        </ul>
      )}
      {!admin && <p className="text-xs text-slate-400">Só o administrador cria e muda os kits.</p>}
      {editar && (
        <ModalKit
          kit={editar === "novo" ? null : editar}
          estoque={estoque}
          onFechar={() => setEditar(null)}
          onSalvo={() => {
            setEditar(null);
            setVersao((v) => v + 1);
          }}
        />
      )}
    </div>
  );
}

function ConfigBaixa() {
  const [momento, setMomento] = useState<MomentoBaixa | null>(null);
  const [erro, setErro] = useState("");
  useEffect(() => {
    api<{ valores: Record<string, string> }>("/api/sis/config")
      .then((j) => setMomento(j.valores.estoque_baixa_em === "conclusao" ? "conclusao" : "aprovacao"))
      .catch(() => setMomento("aprovacao"));
  }, []);
  async function mudar(m: MomentoBaixa) {
    setErro("");
    const antes = momento;
    setMomento(m);
    try {
      await api("/api/sis/config", { method: "PUT", body: JSON.stringify({ chave: "estoque_baixa_em", valor: m }) });
    } catch (e) {
      setMomento(antes);
      setErro(e instanceof Error ? e.message : "Erro.");
    }
  }
  if (!momento) return null;
  return (
    <div className="cartao space-y-2 p-4">
      <span className="rotulo">Os materiais saem do estoque</span>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(MOMENTOS_BAIXA) as MomentoBaixa[]).map((m) => (
          <Chip key={m} ativo={momento === m} onClick={() => mudar(m)}>
            {MOMENTOS_BAIXA[m]}
          </Chip>
        ))}
      </div>
      <p className="text-xs text-slate-500">
        Aprovado pelo link, no sistema ou já criado como aprovado. Se o serviço for cancelado ou voltar a orçamento, tudo volta para o estoque.
      </p>
      {erro && <p className="text-sm text-negativo">{erro}</p>}
    </div>
  );
}

function ModalKit({ kit, estoque, onFechar, onSalvo }: { kit: Kit | null; estoque: ItemEstoque[]; onFechar: () => void; onSalvo: () => void }) {
  const [nome, setNome] = useState(kit?.nome ?? "");
  const [tipo, setTipo] = useState<string | null>(kit?.tipo_servico ?? "Instalação");
  const [padrao, setPadrao] = useState(kit?.padrao ?? false);
  const [linhas, setLinhas] = useState<LinhaMaterial[]>(() =>
    (kit?.itens ?? []).map((i) => ({ item_id: i.item_id, qtd: qtdCampo(i.qtd), por_aparelho: i.por_aparelho })),
  );
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  async function salvar() {
    setErro("");
    if (linhas.some((l) => !(lerQtd(l.qtd) > 0))) return setErro("Preencha a quantidade de todos os materiais.");
    setSalvando(true);
    const corpo = {
      nome,
      tipo_servico: tipo,
      padrao: Boolean(tipo) && padrao,
      itens: linhas.map((l) => ({ item_id: l.item_id, qtd: lerQtd(l.qtd), por_aparelho: Boolean(l.por_aparelho) })),
    };
    try {
      if (kit) await api(`/api/sis/kits/${kit.id}`, { method: "PUT", body: JSON.stringify(corpo) });
      else await api("/api/sis/kits", { method: "POST", body: JSON.stringify(corpo) });
      onSalvo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro.");
      setSalvando(false);
    }
  }
  return (
    <Modal titulo={kit ? "Editar kit" : "Novo kit"} onFechar={onFechar} largura="max-w-lg">
      <div className="space-y-4">
        <label className="block">
          <span className="rotulo">Nome do kit</span>
          <input className="campo py-3" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Instalação parede com parede" />
        </label>
        <div>
          <span className="rotulo">Tipo de serviço</span>
          <div className="flex flex-wrap gap-2">
            <Chip ativo={tipo === null} onClick={() => setTipo(null)}>
              Qualquer
            </Chip>
            {TIPOS_SERVICO.filter((t) => t.nome !== "Outro").map((t) => (
              <Chip key={t.nome} ativo={tipo === t.nome} onClick={() => setTipo(t.nome)}>
                {t.nome}
              </Chip>
            ))}
          </div>
        </div>
        {tipo && (
          <label className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
            <input type="checkbox" className="mt-0.5 h-5 w-5" checked={padrao} onChange={(e) => setPadrao(e.target.checked)} />
            Carregar sozinho em todo orçamento novo de {tipo}
          </label>
        )}
        <div>
          <span className="rotulo">Materiais</span>
          <EditorMateriais linhas={linhas} onMudar={setLinhas} estoque={estoque} modoKit />
          <p className="mt-2 text-xs text-slate-500">
            &quot;Por aparelho&quot; multiplica pela quantidade de aparelhos do orçamento (ex.: 4 buchas por aparelho × 2 aparelhos = 8).
          </p>
        </div>
        {erro && <p className="text-sm text-negativo">{erro}</p>}
        <button onClick={salvar} disabled={salvando} className="btn-primario w-full justify-center py-3.5 text-base">
          {salvando && <Loader2 size={18} className="animate-spin" />} Salvar kit
        </button>
        {kit && <BotaoExcluir url={`/api/sis/kits/${kit.id}`} rotulo="Excluir kit" aviso="Os orçamentos que já usaram o kit não mudam." onExcluido={onSalvo} />}
      </div>
    </Modal>
  );
}
