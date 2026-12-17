"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Layers, Loader2, Package, Plus, Search, Snowflake, Trash2, UserPlus, X } from "lucide-react";
import { nomeEquipamento, type Cliente, type Equipamento } from "@/lib/sistema/clientes";
import { dinheiro, mascaraDeNumero, mascaraValor, valorDaMascara } from "@/lib/sistema/formato";
import { TIPOS_SERVICO, tipoServico, type ChecklistItem, type Ordem } from "@/lib/sistema/ordens";
import { Carregando, Chip, api, lerQuemLancou } from "../financeiro/comum";
import { usePessoas } from "../usePessoas";
import FormCliente from "../clientes/FormCliente";
import FormEquipamento from "../clientes/FormEquipamento";
import { useEstoque } from "../estoque/Estoque";
import { EditorMateriais, lerQtd, qtdCampo, useKits, type LinhaMaterial } from "../estoque/Materiais";
import { aparelhosDaOrdem, materiaisDoKit, necessidadeDeEstoque, somarMateriais, type Kit } from "@/lib/sistema/materiais";

interface ItemForm {
  descricao: string;
  qtd: string;
  valor: string; // máscara "1.234,56"
  estoque_item_id?: number | null;
}

const pad = (n: number) => String(n).padStart(2, "0");
function separarDataHora(iso: string | null) {
  if (!iso) return { data: "", hora: "" };
  const d = new Date(iso);
  return { data: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, hora: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

export default function FormOrdem({
  ordemId,
  clienteInicial,
  tipoInicial,
  equipInicial,
}: {
  ordemId?: number;
  clienteInicial?: number;
  tipoInicial?: string;
  equipInicial?: number[];
}) {
  const router = useRouter();
  const pessoas = usePessoas();
  const [carregando, setCarregando] = useState(Boolean(ordemId));
  const [statusAtual, setStatusAtual] = useState<string>("orcamento");

  const [clienteId, setClienteId] = useState<number | null>(clienteInicial ?? null);
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [equipCliente, setEquipCliente] = useState<Equipamento[]>([]);
  const [busca, setBusca] = useState("");
  const [resultados, setResultados] = useState<Cliente[]>([]);
  const [novoCliente, setNovoCliente] = useState(false);
  const [novoEquip, setNovoEquip] = useState(false);
  const [rodadaCli, setRodadaCli] = useState(0);

  const [tipo, setTipo] = useState(tipoInicial ?? "Higienização");
  const [equipIds, setEquipIds] = useState<number[]>(equipInicial ?? []);
  const [itens, setItens] = useState<ItemForm[]>([]);
  const [desconto, setDesconto] = useState("");
  const [descricao, setDescricao] = useState("");
  const [obsCliente, setObsCliente] = useState("");
  const [garantia, setGarantia] = useState(String(tipoServico(tipoInicial ?? "Higienização").garantia));
  const [validade, setValidade] = useState("7");
  const [data, setData] = useState("");
  const [hora, setHora] = useState("");
  const [tecnico, setTecnico] = useState<string>("");
  const [aprovado, setAprovado] = useState(false);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [verEstoque, setVerEstoque] = useState(false);
  const { itens: estoque } = useEstoque();
  const kits = useKits();
  const [materiais, setMateriais] = useState<LinhaMaterial[]>([]);
  // true enquanto os materiais vêm sozinhos do kit padrão (seguem o tipo e os aparelhos até alguém mexer)
  const [materiaisAuto, setMateriaisAuto] = useState(!ordemId);
  // OS que já tirou do estoque: o saldo mostrado soma de volta o que ela mesma tirou
  const [saidaJaFeita, setSaidaJaFeita] = useState<Map<number, number> | undefined>(undefined);

  // Edição: carrega a OS
  useEffect(() => {
    if (!ordemId) return;
    api<{ ordem: Ordem }>(`/api/sis/ordens/${ordemId}`).then(({ ordem: o }) => {
      setStatusAtual(o.status);
      setClienteId(o.cliente_id);
      setTipo(o.tipo_servico);
      setEquipIds(o.equipamento_ids ?? []);
      setItens(o.itens.map((i) => ({ descricao: i.descricao, qtd: String(i.qtd).replace(".", ","), valor: mascaraDeNumero(i.valor_unit), estoque_item_id: i.estoque_item_id ?? null })));
      setDesconto(mascaraDeNumero(o.desconto));
      setDescricao(o.descricao ?? "");
      setObsCliente(o.observacao_cliente ?? "");
      setGarantia(String(o.garantia_dias));
      setValidade(String(o.validade_dias));
      const dh = separarDataHora(o.agendado_para);
      setData(dh.data);
      setHora(dh.hora);
      setTecnico(o.tecnico_id ? String(o.tecnico_id) : "");
      setChecklist(o.checklist ?? []);
      setMateriais((o.materiais ?? []).map((m) => ({ item_id: m.estoque_item_id, qtd: qtdCampo(m.qtd) })));
      if (o.estoque_baixado_em) {
        setSaidaJaFeita(new Map(necessidadeDeEstoque(o.itens, o.materiais).map((m) => [m.estoque_item_id, m.qtd])));
      }
      setCarregando(false);
    });
  }, [ordemId]);

  // Cliente escolhido: dados + aparelhos
  useEffect(() => {
    if (!clienteId) return;
    let ativo = true;
    api<{ cliente: Cliente; equipamentos: Equipamento[] }>(`/api/sis/clientes/${clienteId}`).then((j) => {
      if (!ativo) return;
      setCliente(j.cliente);
      setEquipCliente(j.equipamentos.filter((e) => e.ativo));
    });
    return () => {
      ativo = false;
    };
  }, [clienteId, rodadaCli]);

  // Busca de cliente
  useEffect(() => {
    if (clienteId || busca.trim().length < 2) return;
    const t = setTimeout(() => {
      api<{ clientes: Cliente[] }>(`/api/sis/clientes?busca=${encodeURIComponent(busca.trim())}`).then((j) => setResultados(j.clientes.slice(0, 8)));
    }, 250);
    return () => clearTimeout(t);
  }, [busca, clienteId]);

  const t = tipoServico(tipo);
  const subtotal = useMemo(
    () => itens.reduce((a, i) => a + (Number(i.qtd.replace(",", ".")) || 0) * valorDaMascara(i.valor), 0),
    [itens],
  );
  const total = Math.max(0, subtotal - valorDaMascara(desconto));

  // quantos aparelhos o serviço atende (para os materiais "por aparelho" dos kits)
  const aparelhos = aparelhosDaOrdem({
    equipamento_ids: equipIds,
    itens: itens.map((i) => ({ descricao: i.descricao, qtd: lerQtd(i.qtd), estoque_item_id: i.estoque_item_id })),
  });
  const kitsDoTipo = (kits ?? []).filter((k) => !k.tipo_servico || k.tipo_servico === tipo);

  // orçamento novo: o kit padrão do tipo de serviço entra sozinho (segue o tipo e os aparelhos até alguém mexer)
  const kitPadrao = (kits ?? []).find((x) => x.padrao && x.tipo_servico === tipo);
  const materiaisVistos: LinhaMaterial[] = materiaisAuto
    ? kitPadrao
      ? materiaisDoKit(kitPadrao, aparelhos).map((m) => ({ item_id: m.estoque_item_id, qtd: qtdCampo(m.qtd) }))
      : []
    : materiais;

  function carregarKit(k: Kit) {
    const atuais = materiaisVistos.map((l) => ({ estoque_item_id: l.item_id, qtd: lerQtd(l.qtd) }));
    setMateriais(somarMateriais(atuais, materiaisDoKit(k, aparelhos)).map((m) => ({ item_id: m.estoque_item_id, qtd: qtdCampo(m.qtd) })));
    setMateriaisAuto(false);
  }

  function escolherTipo(nome: string) {
    setTipo(nome);
    setGarantia(String(tipoServico(nome).garantia));
  }
  function addItem(descricao = "") {
    // higienização/manutenção: a quantidade sugerida é o número de aparelhos marcados
    const qtd = descricao && equipIds.length > 1 && /Higieniza|Manuten|Visita PMOC/.test(descricao) ? String(equipIds.length) : "1";
    setItens((x) => [...x, { descricao, qtd, valor: "" }]);
  }
  const setItem = (k: number, campo: keyof ItemForm, v: string) =>
    setItens((x) => x.map((i, n) => (n === k ? { ...i, [campo]: campo === "valor" ? mascaraValor(v) : v } : i)));

  async function salvar() {
    setErro("");
    if (!clienteId) return setErro("Escolha o cliente.");
    if (!itens.some((i) => i.descricao.trim())) return setErro("Adicione pelo menos um item com valor.");
    if (data && !hora) return setErro("Escolha também a hora.");
    if (materiaisVistos.some((l) => !(lerQtd(l.qtd) > 0))) return setErro("Preencha a quantidade de todos os materiais (ou remova).");
    setSalvando(true);
    const agendado = data && hora ? new Date(`${data}T${hora}:00`).toISOString() : null;
    const corpo = {
      cliente_id: clienteId,
      tipo_servico: tipo,
      descricao,
      itens: itens.map((i) => ({
        descricao: i.descricao.trim(),
        qtd: Number(i.qtd.replace(",", ".")) || 0,
        valor_unit: valorDaMascara(i.valor),
        estoque_item_id: i.estoque_item_id ?? null,
      })),
      desconto: valorDaMascara(desconto),
      materiais: materiaisVistos.map((l) => ({ estoque_item_id: l.item_id, qtd: lerQtd(l.qtd) })).filter((m) => m.qtd > 0),
      equipamento_ids: equipIds,
      tecnico_id: tecnico ? Number(tecnico) : null,
      agendado_para: agendado,
      validade_dias: Number(validade),
      garantia_dias: Number(garantia),
      checklist: ordemId ? checklist : t.checklist.map((item) => ({ item, feito: false })),
      observacao_cliente: obsCliente,
      aprovado,
      criado_por_id: Number(lerQuemLancou()) || null,
    };
    try {
      if (ordemId) {
        const r = await api<{ avisos?: string[] }>(`/api/sis/ordens/${ordemId}`, { method: "PUT", body: JSON.stringify(corpo) });
        guardarAvisosEstoque(r.avisos);
        router.push(`/sistema/os/${ordemId}`);
      } else {
        const r = await api<{ id: number; avisos?: string[] }>("/api/sis/ordens", { method: "POST", body: JSON.stringify(corpo) });
        guardarAvisosEstoque(r.avisos);
        router.push(`/sistema/os/${r.id}`);
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao salvar.");
      setSalvando(false);
    }
  }

  if (carregando) return <Carregando />;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link href={ordemId ? `/sistema/os/${ordemId}` : "/sistema/agenda"} className="inline-flex items-center gap-1 text-sm font-medium text-slate-500">
        <ArrowLeft size={16} /> Voltar
      </Link>
      <h1 className="text-2xl font-semibold text-tinta">{ordemId ? `Editar serviço #${ordemId}` : "Novo orçamento / serviço"}</h1>

      {/* Cliente */}
      <section className="cartao space-y-3 p-4 sm:p-5">
        <h2 className="text-[15px] font-semibold">Cliente</h2>
        {clienteId && cliente ? (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
            <div className="min-w-0">
              <p className="truncate font-semibold text-tinta">{cliente.nome}</p>
              <p className="truncate text-xs text-slate-500">{[cliente.telefone, cliente.bairro].filter(Boolean).join(" · ")}</p>
            </div>
            {!ordemId && (
              <button
                onClick={() => {
                  setClienteId(null);
                  setCliente(null);
                  setEquipIds([]);
                  setBusca("");
                }}
                className="shrink-0 p-1 text-slate-400"
                aria-label="Trocar cliente"
              >
                <X size={18} />
              </button>
            )}
          </div>
        ) : clienteId ? (
          <Carregando />
        ) : (
          <>
            <div className="relative">
              <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className="campo py-3 pl-11" placeholder="Buscar por nome ou telefone" value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
            </div>
            {busca.trim().length >= 2 && (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {resultados.map((c) => (
                  <li key={c.id}>
                    <button onClick={() => setClienteId(c.id)} className="w-full px-3 py-2.5 text-left">
                      <span className="block font-medium text-slate-800">{c.nome}</span>
                      <span className="text-xs text-slate-500">{[c.telefone, c.bairro].filter(Boolean).join(" · ")}</span>
                    </button>
                  </li>
                ))}
                {!resultados.length && <li className="px-3 py-2.5 text-sm text-slate-400">Ninguém encontrado.</li>}
              </ul>
            )}
            <button onClick={() => setNovoCliente(true)} className="btn-secundario w-full justify-center">
              <UserPlus size={16} /> Cadastrar cliente novo
            </button>
          </>
        )}
      </section>

      {/* Tipo de serviço */}
      <section className="cartao space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="mb-2 font-semibold text-tinta">Serviço</h2>
          <div className="flex flex-wrap gap-2">
            {TIPOS_SERVICO.map((x) => (
              <Chip key={x.nome} ativo={tipo === x.nome} onClick={() => escolherTipo(x.nome)}>
                {x.nome}
              </Chip>
            ))}
          </div>
        </div>

        {clienteId && (
          <div>
            <span className="rotulo">Aparelhos do serviço</span>
            <div className="flex flex-wrap gap-2">
              {equipCliente.map((e) => (
                <Chip
                  key={e.id}
                  ativo={equipIds.includes(e.id)}
                  onClick={() => setEquipIds((x) => (x.includes(e.id) ? x.filter((i) => i !== e.id) : [...x, e.id]))}
                >
                  <Snowflake size={13} className="-mt-0.5 mr-1 inline" />
                  {nomeEquipamento(e)}
                </Chip>
              ))}
              <button type="button" onClick={() => setNovoEquip(true)} className="chip border-dashed text-marca">
                <Plus size={13} className="-mt-0.5 mr-1 inline" /> Aparelho
              </button>
            </div>
          </div>
        )}

        <label className="block">
          <span className="rotulo">Descrição (opcional)</span>
          <textarea className="campo min-h-[56px]" value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: ar pingando na sala, cliente pediu para olhar o barulho" />
        </label>
      </section>

      {/* Itens e valores */}
      <section className="cartao space-y-3 p-4 sm:p-5">
        <h2 className="text-[15px] font-semibold">Itens e valores</h2>
        {t.itens.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {t.itens.map((s) => (
              <button key={s} type="button" onClick={() => addItem(s)} className="rounded-full bg-marca-suave px-3 py-1.5 text-xs font-medium text-marca-tinta active:scale-95">
                + {s}
              </button>
            ))}
          </div>
        )}
        <ul className="space-y-2">
          {itens.map((i, k) => (
            <li key={k} className="rounded-xl border border-slate-200 p-3">
              <div className="flex gap-2">
                {i.estoque_item_id && <Package size={18} className="mt-2.5 shrink-0 text-marca" aria-label="Do estoque" />}
                <input className="campo" placeholder="Descrição" value={i.descricao} onChange={(e) => setItem(k, "descricao", e.target.value)} />
                <button onClick={() => setItens((x) => x.filter((_, n) => n !== k))} className="shrink-0 p-2 text-slate-300 hover:text-red-500" aria-label="Remover">
                  <Trash2 size={17} />
                </button>
              </div>
              <div className="mt-2 grid grid-cols-[80px_1fr_auto] items-center gap-2">
                <input className="campo text-center" inputMode="decimal" value={i.qtd} onChange={(e) => setItem(k, "qtd", e.target.value)} aria-label="Quantidade" />
                <input className="campo" inputMode="numeric" placeholder="Valor (R$)" value={i.valor} onChange={(e) => setItem(k, "valor", e.target.value)} />
                <span className="w-24 text-right text-sm font-semibold text-slate-800">
                  {dinheiro((Number(i.qtd.replace(",", ".")) || 0) * valorDaMascara(i.valor))}
                </span>
              </div>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => addItem()} className="btn-secundario justify-center">
            <Plus size={16} /> Adicionar item
          </button>
          <button type="button" onClick={() => setVerEstoque(!verEstoque)} className="btn-secundario justify-center">
            <Package size={16} /> Peça do estoque
          </button>
        </div>
        {verEstoque && (
          <div className="rounded-xl border border-slate-200 p-2">
            {!estoque?.filter((x) => x.ativo).length ? (
              <p className="p-2 text-sm text-slate-400">Nenhum item no estoque ainda.</p>
            ) : (
              <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto">
                {estoque
                  .filter((x) => x.ativo)
                  .map((x) => (
                    <li key={x.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setItens((l) => [...l, { descricao: x.nome, qtd: "1", valor: mascaraDeNumero(x.preco_venda || null), estoque_item_id: x.id }]);
                          setVerEstoque(false);
                        }}
                        className="flex w-full justify-between gap-2 px-2 py-2 text-left text-sm"
                      >
                        <span className="text-slate-800">{x.nome}</span>
                        <span className="shrink-0 text-xs text-slate-500">
                          tem {x.quantidade.toLocaleString("pt-BR")} {x.unidade}
                          {x.preco_venda ? ` · ${dinheiro(x.preco_venda)}` : ""}
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            )}
            <p className="px-2 pt-1 text-xs text-slate-500">Ao concluir o serviço, a quantidade sai do estoque sozinha.</p>
          </div>
        )}
        <div className="grid grid-cols-2 items-end gap-3 border-t border-slate-100 pt-3">
          <label>
            <span className="rotulo">Desconto (R$)</span>
            <input className="campo" inputMode="numeric" value={desconto} onChange={(e) => setDesconto(mascaraValor(e.target.value))} placeholder="0,00" />
          </label>
          <div className="text-right">
            <p className="text-xs text-slate-500">Total</p>
            <p className="text-2xl font-semibold text-tinta">{dinheiro(total)}</p>
          </div>
        </div>
      </section>

      {/* Materiais (lista de materiais / kit) */}
      <section className="cartao space-y-3 p-4 sm:p-5">
        <div>
          <h2 className="text-[15px] font-semibold">Materiais que serão usados</h2>
          <p className="text-xs text-slate-500">
            O cliente vê o nome e a quantidade, sem preço. Saem do estoque sozinhos quando o orçamento é aprovado.
          </p>
        </div>
        {kitsDoTipo.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {kitsDoTipo.map((k) => (
              <button key={k.id} type="button" onClick={() => carregarKit(k)} className="rounded-full bg-marca-suave px-3 py-1.5 text-xs font-medium text-marca-tinta active:scale-95">
                <Layers size={12} className="-mt-0.5 mr-1 inline" />
                {k.nome}
              </button>
            ))}
          </div>
        )}
        {materiaisAuto && materiaisVistos.length > 0 && (
          <p className="text-xs text-slate-500">Kit padrão de {tipo} carregado para {aparelhos} aparelho(s). Ajuste se precisar.</p>
        )}
        {estoque ? (
          <EditorMateriais
            linhas={materiaisVistos}
            onMudar={(l) => {
              setMateriais(l);
              setMateriaisAuto(false);
            }}
            estoque={estoque}
            saidaJaFeita={saidaJaFeita}
          />
        ) : (
          <Carregando />
        )}
        {saidaJaFeita && <p className="text-xs text-alerta">Este serviço já tirou do estoque. Ao salvar, o estoque é acertado com a nova lista.</p>}
      </section>

      {/* Condições */}
      <section className="cartao space-y-4 p-4 sm:p-5">
        <div>
          <span className="rotulo">Garantia</span>
          <div className="flex flex-wrap gap-2">
            {["0", "30", "90", "180", "365"].map((g) => (
              <Chip key={g} ativo={garantia === g} onClick={() => setGarantia(g)}>
                {g === "0" ? "Sem garantia" : g === "365" ? "1 ano" : `${g} dias`}
              </Chip>
            ))}
          </div>
        </div>
        {(!ordemId || statusAtual === "orcamento") && (
          <div>
            <span className="rotulo">Validade do orçamento</span>
            <div className="flex flex-wrap gap-2">
              {["3", "7", "15", "30"].map((v) => (
                <Chip key={v} ativo={validade === v} onClick={() => setValidade(v)}>
                  {v} dias
                </Chip>
              ))}
            </div>
          </div>
        )}
        <label className="block">
          <span className="rotulo">Observação para o cliente (aparece no orçamento/recibo)</span>
          <textarea className="campo min-h-[56px]" value={obsCliente} onChange={(e) => setObsCliente(e.target.value)} placeholder="Ex.: pagamento em até 2x no cartão" />
        </label>
      </section>

      {/* Agenda */}
      <section className="cartao space-y-4 p-4 sm:p-5">
        <h2 className="text-[15px] font-semibold">Agendar (opcional)</h2>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="rotulo">Dia</span>
            <input type="date" className="campo" value={data} onChange={(e) => setData(e.target.value)} />
          </label>
          <label>
            <span className="rotulo">Hora</span>
            <input type="time" className="campo" value={hora} onChange={(e) => setHora(e.target.value)} step={900} />
          </label>
        </div>
        <div>
          <span className="rotulo">Técnico</span>
          <div className="flex flex-wrap gap-2">
            {pessoas
              .filter((p) => p.ativo && p.tecnico !== false)
              .map((p) => (
                <Chip key={p.id} ativo={tecnico === String(p.id)} onClick={() => setTecnico(tecnico === String(p.id) ? "" : String(p.id))}>
                  {p.nome}
                </Chip>
              ))}
          </div>
        </div>
      </section>

      {!ordemId && (
        <section className="cartao p-4 sm:p-5">
          <span className="rotulo">Situação</span>
          <div className="flex flex-wrap gap-2">
            <Chip ativo={!aprovado} onClick={() => setAprovado(false)}>
              Orçamento (cliente vai aprovar)
            </Chip>
            <Chip ativo={aprovado} onClick={() => setAprovado(true)}>
              Cliente já aprovou
            </Chip>
          </div>
        </section>
      )}

      {erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-negativo">{erro}</p>}
      <button onClick={salvar} disabled={salvando} className="btn-primario w-full justify-center py-4 text-lg">
        {salvando && <Loader2 size={20} className="animate-spin" />}
        {ordemId ? "Salvar alterações" : aprovado ? "Criar serviço" : "Criar orçamento"}
      </button>

      {novoCliente && (
        <FormCliente
          onFechar={() => setNovoCliente(false)}
          onSalvo={(id) => {
            setNovoCliente(false);
            setClienteId(id);
          }}
        />
      )}
      {novoEquip && clienteId && (
        <FormEquipamento
          clienteId={clienteId}
          onFechar={() => setNovoEquip(false)}
          onSalvo={() => {
            setNovoEquip(false);
            setRodadaCli((r) => r + 1);
          }}
        />
      )}
    </div>
  );
}

/** Avisos de estoque insuficiente vindos do salvamento, para a tela do serviço mostrar. */
function guardarAvisosEstoque(avisos?: string[]) {
  if (avisos?.length) sessionStorage.setItem("avisos_estoque", JSON.stringify(avisos));
}
