"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Archive, ArrowDownToLine, ArrowUpFromLine, Loader2, Pencil, Plus, Sparkles, Target, Trash2 } from "lucide-react";
import {
  EMOJIS_CAIXINHA,
  nomeDono,
  type Caixinha,
  type MovCaixinha,
  type TipoMov,
} from "@/lib/sistema/tipos";
import {
  dataBR,
  dinheiro,
  hojeISO,
  mascaraDeNumero,
  mascaraValor,
  periodoMes,
  valorDaMascara,
} from "@/lib/sistema/formato";
import {
  Carregando,
  Chip,
  ErroApi,
  Modal,
  SeletorCentro,
  Vazio,
  api,
  lerQuemLancou,
  salvarQuemLancou,
  type Cadastros,
} from "./comum";

// ---------- Busca das caixinhas (com totais de um período) ----------

export function useCaixinhas(de: string, ate: string, versao: number, arquivadas = false) {
  const [dados, setDados] = useState<Caixinha[]>([]);
  const [carregada, setCarregada] = useState<string | null>(null);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [rodada, setRodada] = useState(0);
  const chave = `de=${de}&ate=${ate}${arquivadas ? "&arquivadas=1" : ""}&v=${versao}`;

  useEffect(() => {
    let ativo = true;
    api<{ caixinhas: Caixinha[] }>(`/api/fin/caixinhas?${chave}`)
      .then((j) => {
        if (!ativo) return;
        setDados(j.caixinhas);
        setErro(null);
      })
      .catch((e) => ativo && setErro(e instanceof ErroApi ? e : new ErroApi("Erro inesperado.", 500)))
      .finally(() => ativo && setCarregada(`${chave}#${rodada}`));
    return () => {
      ativo = false;
    };
  }, [chave, rodada]);

  const recarregar = useCallback(() => setRodada((r) => r + 1), []);
  return { dados, carregando: carregada !== `${chave}#${rodada}`, erro, recarregar };
}

export function filtrarPorCentro(cxs: Caixinha[], centro: string) {
  if (centro === "empresa") return cxs.filter((c) => c.centro === "empresa");
  if (centro === "pessoal") return cxs.filter((c) => c.centro === "pessoal");
  if (centro.startsWith("p")) return cxs.filter((c) => `p${c.pessoa_id}` === centro);
  return cxs;
}

/** Quanto guardar por mês para chegar na meta até o prazo. */
export function plano(c: Pick<Caixinha, "meta" | "prazo" | "saldo">) {
  if (!c.meta) return null;
  const falta = Math.max(0, c.meta - c.saldo);
  const pct = Math.min(1, c.saldo / c.meta);
  if (!c.prazo || falta === 0) return { falta, pct, porMes: null as number | null, meses: null as number | null };
  const h = new Date();
  const [y, m] = c.prazo.split("-").map(Number);
  const meses = Math.max(1, (y - h.getFullYear()) * 12 + (m - 1 - h.getMonth()) + 1);
  return { falta, pct, porMes: falta / meses, meses };
}

// ---------- Tela ----------

export default function Caixinhas({
  cadastros,
  versao,
  onAlterado,
}: {
  cadastros: Cadastros;
  versao: number;
  onAlterado: () => void;
}) {
  const mes = periodoMes();
  const [verArquivadas, setVerArquivadas] = useState(false);
  const { dados, carregando, erro } = useCaixinhas(mes.de, mes.ate, versao, verArquivadas);
  const [centro, setCentro] = useState("todos");
  const [aberta, setAberta] = useState<number | null>(null);
  const [form, setForm] = useState<Caixinha | "nova" | null>(null);

  const ativas = filtrarPorCentro(
    dados.filter((c) => !c.arquivada),
    centro,
  );
  const arquivadas = filtrarPorCentro(
    dados.filter((c) => c.arquivada),
    centro,
  );
  const total = ativas.reduce((a, c) => a + c.saldo, 0);
  const guardou = ativas.reduce((a, c) => a + c.guardou, 0);
  const resgatou = ativas.reduce((a, c) => a + c.resgatou, 0);
  const rendeu = ativas.reduce((a, c) => a + c.rendeu, 0);
  const caixinhaAberta = dados.find((c) => c.id === aberta) ?? null;

  return (
    <div className="space-y-5">
      {/* Total guardado */}
      <div className="rounded-2xl bg-gradient-to-br from-[#0C2D6B] via-[#1a4fa3] to-[#2B7DE9] p-5 text-white shadow-lg sm:p-6">
        <p className="text-sm text-white/75">Total guardado nas caixinhas</p>
        <p className="mt-1 font-outfit text-4xl font-bold">{dinheiro(total)}</p>
        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-white/60">Neste mês</p>
        <div className="mt-1.5 grid grid-cols-3 gap-2">
          {[
            ["Guardou", `+${dinheiro(guardou)}`],
            ["Rendeu", `+${dinheiro(rendeu)}`],
            ["Resgatou", `–${dinheiro(resgatou)}`],
          ].map(([r, v]) => (
            <div key={r} className="min-w-0 rounded-xl bg-white/10 px-2.5 py-2">
              <p className="text-xs text-white/70">{r}</p>
              <p className="truncate whitespace-nowrap text-[13px] font-semibold sm:text-sm">{v}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="-mx-1 overflow-x-auto px-1">
        <SeletorCentro valor={centro} onChange={setCentro} pessoas={cadastros.pessoas} />
      </div>

      {erro ? (
        <div className="cartao p-6 text-sm text-red-700">{erro.message}</div>
      ) : carregando && !dados.length ? (
        <Carregando />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ativas.map((c) => (
            <CartaoCaixinha key={c.id} c={c} onClick={() => setAberta(c.id)} />
          ))}
          <button
            onClick={() => setForm("nova")}
            className="flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 p-5 text-slate-500 transition hover:border-[#2B7DE9] hover:text-[#2B7DE9] active:scale-[0.99]"
          >
            <Plus size={26} />
            <span className="font-semibold">Nova caixinha</span>
          </button>
        </div>
      )}

      {!carregando && ativas.length === 0 && !erro && (
        <p className="text-center text-sm text-slate-500">
          Crie uma caixinha para cada objetivo: reserva de emergência, carro novo, impostos, férias…
        </p>
      )}

      <div className="pt-2">
        <button onClick={() => setVerArquivadas(!verArquivadas)} className="text-sm font-medium text-slate-500 underline">
          {verArquivadas ? "Esconder arquivadas" : "Ver caixinhas arquivadas"}
        </button>
        {verArquivadas && (
          <div className="mt-3 grid gap-3 opacity-70 sm:grid-cols-2 lg:grid-cols-3">
            {arquivadas.length ? (
              arquivadas.map((c) => <CartaoCaixinha key={c.id} c={c} onClick={() => setAberta(c.id)} />)
            ) : (
              <p className="text-sm text-slate-400">Nenhuma caixinha arquivada.</p>
            )}
          </div>
        )}
      </div>

      {caixinhaAberta && (
        <DetalheCaixinha
          c={caixinhaAberta}
          cadastros={cadastros}
          onFechar={() => setAberta(null)}
          onEditar={() => setForm(caixinhaAberta)}
          onAlterado={onAlterado}
        />
      )}
      {form && (
        <FormCaixinha
          cadastros={cadastros}
          caixinha={form === "nova" ? null : form}
          onFechar={() => setForm(null)}
          onSalvo={(id) => {
            setForm(null);
            if (id) setAberta(id);
            onAlterado();
          }}
        />
      )}
    </div>
  );
}

function CartaoCaixinha({ c, onClick }: { c: Caixinha; onClick: () => void }) {
  const p = plano(c);
  return (
    <button onClick={onClick} className="cartao flex flex-col p-4 text-left transition hover:border-[#2B7DE9]/50 active:scale-[0.99] sm:p-5">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-2xl">{c.emoji}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-900">{c.nome}</p>
          <p className="truncate text-xs text-slate-500">{nomeDono(c)}</p>
        </div>
      </div>
      <p className="mt-3 font-outfit text-2xl font-bold text-slate-900">{dinheiro(c.saldo)}</p>
      {p ? (
        <div className="mt-2">
          <div className="h-2 rounded-full bg-slate-100">
            <div
              className={`h-2 rounded-full ${p.pct >= 1 ? "bg-emerald-500" : "bg-[#2B7DE9]"}`}
              style={{ width: `${Math.max(2, p.pct * 100)}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            {p.pct >= 1 ? "🎉 Meta atingida" : `${Math.floor(p.pct * 100)}% de ${dinheiro(c.meta!)}`}
            {c.prazo && p.pct < 1 ? ` · até ${dataBR(c.prazo).slice(3)}` : ""}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-xs text-slate-400">Sem meta</p>
      )}
    </button>
  );
}

// ---------- Detalhe: guardar, resgatar, rendeu, histórico ----------

const TIPOS: Array<{ id: TipoMov; nome: string; cor: string; icone: typeof Plus }> = [
  { id: "guardar", nome: "Guardar", cor: "bg-[#2B7DE9]", icone: ArrowDownToLine },
  { id: "resgatar", nome: "Resgatar", cor: "bg-slate-700", icone: ArrowUpFromLine },
  { id: "rendimento", nome: "Rendeu", cor: "bg-emerald-600", icone: Sparkles },
];

function DetalheCaixinha({
  c,
  cadastros,
  onFechar,
  onEditar,
  onAlterado,
}: {
  c: Caixinha;
  cadastros: Cadastros;
  onFechar: () => void;
  onEditar: () => void;
  onAlterado: () => void;
}) {
  const pessoas = cadastros.pessoas.filter((p) => p.ativo);
  const [modo, setModo] = useState<TipoMov | null>(null);
  const [valor, setValor] = useState("");
  const [quem, setQuem] = useState(() => lerQuemLancou());
  const [data, setData] = useState(hojeISO);
  const [obs, setObs] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [movs, setMovs] = useState<MovCaixinha[] | null>(null);
  const [rodada, setRodada] = useState(0);
  const [apagar, setApagar] = useState<number | null>(null);
  const [confirmarExcluir, setConfirmarExcluir] = useState(false);

  useEffect(() => {
    let ativo = true;
    api<{ movimentos: MovCaixinha[] }>(`/api/fin/caixinhas/${c.id}/movimentos`)
      .then((j) => ativo && setMovs(j.movimentos))
      .catch(() => ativo && setMovs([]));
    return () => {
      ativo = false;
    };
  }, [c.id, rodada]);

  const p = plano(c);
  const tipoAtual = TIPOS.find((t) => t.id === modo);

  async function confirmar() {
    setErro("");
    const v = valorDaMascara(valor);
    if (!v) return setErro("Digite o valor.");
    if (!quem) return setErro("Toque em quem está lançando.");
    setSalvando(true);
    try {
      await api(`/api/fin/caixinhas/${c.id}/movimentos`, {
        method: "POST",
        body: JSON.stringify({ tipo: modo, valor: v, data, lancado_por_id: Number(quem), observacao: obs }),
      });
      salvarQuemLancou(quem);
      setModo(null);
      setValor("");
      setObs("");
      setData(hojeISO());
      setRodada((r) => r + 1);
      onAlterado();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function apagarMov(id: number) {
    setErro("");
    try {
      await api(`/api/fin/caixinhas/movimentos/${id}`, { method: "DELETE" });
      setApagar(null);
      setRodada((r) => r + 1);
      onAlterado();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao apagar.");
    }
  }

  async function arquivar() {
    await api(`/api/fin/caixinhas/${c.id}`, { method: "PATCH", body: JSON.stringify({ arquivada: !c.arquivada }) });
    onAlterado();
    onFechar();
  }

  async function excluir() {
    setErro("");
    try {
      await api(`/api/fin/caixinhas/${c.id}`, { method: "DELETE" });
      onAlterado();
      onFechar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao excluir.");
      setConfirmarExcluir(false);
    }
  }

  return (
    <Modal titulo={`${c.emoji} ${c.nome}`} onFechar={onFechar} largura="max-w-lg">
      <div className="space-y-5">
        <div className="text-center">
          <p className="text-sm text-slate-500">{nomeDono(c)}</p>
          <p className="mt-1 font-outfit text-4xl font-bold text-slate-900">{dinheiro(c.saldo)}</p>
          {p && (
            <div className="mx-auto mt-3 max-w-sm">
              <div className="h-2.5 rounded-full bg-slate-100">
                <div
                  className={`h-2.5 rounded-full ${p.pct >= 1 ? "bg-emerald-500" : "bg-[#2B7DE9]"}`}
                  style={{ width: `${Math.max(2, p.pct * 100)}%` }}
                />
              </div>
              <p className="mt-2 text-sm text-slate-600">
                {p.pct >= 1 ? (
                  <>🎉 Meta de {dinheiro(c.meta!)} atingida!</>
                ) : (
                  <>
                    <Target size={14} className="-mt-0.5 inline text-[#2B7DE9]" /> Faltam <b>{dinheiro(p.falta)}</b> para{" "}
                    {dinheiro(c.meta!)}
                    {p.porMes !== null && (
                      <>
                        <br />
                        Guardando <b>{dinheiro(p.porMes)} por mês</b>, chega lá até {dataBR(c.prazo).slice(3)}.
                      </>
                    )}
                  </>
                )}
              </p>
            </div>
          )}
        </div>

        {/* Ações */}
        {!c.arquivada && (
          <div className="grid grid-cols-3 gap-2">
            {TIPOS.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setModo(modo === t.id ? null : t.id);
                  setErro("");
                }}
                className={`flex flex-col items-center gap-1 rounded-xl py-3 text-sm font-semibold transition active:scale-95 ${
                  modo === t.id ? `${t.cor} text-white` : "bg-slate-100 text-slate-700"
                }`}
              >
                <t.icone size={20} />
                {t.nome}
              </button>
            ))}
          </div>
        )}

        {modo && tipoAtual && (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <input
              inputMode="numeric"
              placeholder="0,00"
              autoFocus
              value={valor}
              onChange={(e) => setValor(mascaraValor(e.target.value))}
              className="w-full rounded-xl border-2 border-slate-200 bg-white py-3 text-center font-outfit text-3xl font-bold text-slate-900 outline-none placeholder:text-slate-300 focus:border-[#2B7DE9]"
            />
            {modo === "resgatar" && (
              <p className="-mt-2 text-center text-xs text-slate-500">Disponível: {dinheiro(c.saldo)}</p>
            )}
            <div>
              <p className="rotulo">Quem está lançando</p>
              <div className="flex flex-wrap gap-2">
                {pessoas.map((pp) => (
                  <Chip key={pp.id} ativo={quem === String(pp.id)} onClick={() => setQuem(String(pp.id))}>
                    {pp.nome}
                  </Chip>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-[1fr_auto] gap-3">
              <label>
                <span className="rotulo">Observação (opcional)</span>
                <input className="campo" value={obs} onChange={(e) => setObs(e.target.value)} />
              </label>
              <label>
                <span className="rotulo">Data</span>
                <input type="date" className="campo w-[150px]" value={data} onChange={(e) => setData(e.target.value)} />
              </label>
            </div>
            <button
              onClick={confirmar}
              disabled={salvando}
              className={`flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-base font-bold text-white ${tipoAtual.cor} disabled:opacity-60`}
            >
              {salvando && <Loader2 size={18} className="animate-spin" />}
              {modo === "guardar" ? "Guardar dinheiro" : modo === "resgatar" ? "Resgatar dinheiro" : "Registrar rendimento"}
            </button>
          </div>
        )}

        {erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</p>}

        {/* Histórico */}
        <div>
          <h3 className="mb-2 font-outfit font-semibold text-slate-900">Histórico</h3>
          {movs === null ? (
            <Carregando />
          ) : movs.length === 0 ? (
            <Vazio texto="Nenhum movimento ainda. Toque em Guardar para começar." />
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {movs.map((m) => {
                const t = TIPOS.find((x) => x.id === m.tipo)!;
                const entra = m.tipo !== "resgatar";
                return (
                  <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        m.tipo === "guardar" ? "bg-blue-50 text-[#2B7DE9]" : m.tipo === "rendimento" ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      <t.icone size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-800">
                        {t.nome === "Rendeu" ? "Rendimento" : t.nome === "Guardar" ? "Guardou" : "Resgatou"}
                        <span className="font-normal text-slate-500"> · {dataBR(m.data)}</span>
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {m.lancado_por_nome ?? ""}
                        {m.observacao ? ` · ${m.observacao}` : ""}
                      </p>
                    </div>
                    <span className={`shrink-0 text-sm font-bold ${entra ? "text-emerald-600" : "text-slate-700"}`}>
                      {entra ? "+" : "–"} {dinheiro(m.valor)}
                    </span>
                    {apagar === m.id ? (
                      <button onClick={() => apagarMov(m.id)} className="shrink-0 rounded-lg bg-red-600 px-2 py-1 text-xs font-semibold text-white">
                        Apagar?
                      </button>
                    ) : (
                      <button onClick={() => setApagar(m.id)} className="shrink-0 p-1 text-slate-300 hover:text-red-500" aria-label="Apagar">
                        <Trash2 size={15} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <button onClick={onEditar} className="btn-secundario">
            <Pencil size={15} /> Editar
          </button>
          <button onClick={arquivar} className="btn-secundario">
            <Archive size={15} /> {c.arquivada ? "Desarquivar" : "Arquivar"}
          </button>
          {Math.abs(c.saldo) < 0.01 &&
            (confirmarExcluir ? (
              <button onClick={excluir} className="btn-perigo">
                Confirmar exclusão
              </button>
            ) : (
              <button onClick={() => setConfirmarExcluir(true)} className="btn text-red-600 hover:bg-red-50">
                <Trash2 size={15} /> Excluir
              </button>
            ))}
        </div>
      </div>
    </Modal>
  );
}

// ---------- Nova / editar caixinha ----------

function FormCaixinha({
  cadastros,
  caixinha,
  onFechar,
  onSalvo,
}: {
  cadastros: Cadastros;
  caixinha: Caixinha | null;
  onFechar: () => void;
  onSalvo: (id: number | null) => void;
}) {
  const pessoas = cadastros.pessoas.filter((p) => p.ativo || p.id === caixinha?.pessoa_id);
  const [nome, setNome] = useState(caixinha?.nome ?? "");
  const [emoji, setEmoji] = useState(caixinha?.emoji ?? "💰");
  const [dono, setDono] = useState(caixinha?.centro === "pessoal" ? String(caixinha.pessoa_id) : "empresa");
  const [meta, setMeta] = useState(mascaraDeNumero(caixinha?.meta ?? null));
  const [prazo, setPrazo] = useState(caixinha?.prazo ?? "");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const sugestoes = useMemo(
    () => ["Reserva de emergência", "Impostos", "Carro novo", "Férias", "Ferramentas", "13º dos funcionários"],
    [],
  );

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setSalvando(true);
    const corpo = {
      nome,
      emoji,
      centro: dono === "empresa" ? "empresa" : "pessoal",
      pessoa_id: dono === "empresa" ? null : Number(dono),
      meta: meta ? valorDaMascara(meta) : null,
      prazo: prazo || null,
    };
    try {
      if (caixinha) {
        await api(`/api/fin/caixinhas/${caixinha.id}`, { method: "PUT", body: JSON.stringify(corpo) });
        onSalvo(null);
      } else {
        const r = await api<{ id: number }>(`/api/fin/caixinhas`, { method: "POST", body: JSON.stringify(corpo) });
        onSalvo(r.id);
      }
    } catch (er) {
      setErro(er instanceof Error ? er.message : "Erro ao salvar.");
      setSalvando(false);
    }
  }

  return (
    <Modal titulo={caixinha ? "Editar caixinha" : "Nova caixinha"} onFechar={onFechar} largura="max-w-lg">
      <form onSubmit={salvar} className="space-y-5">
        <div>
          <p className="rotulo">Ícone</p>
          <div className="flex flex-wrap gap-2">
            {EMOJIS_CAIXINHA.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setEmoji(em)}
                className={`flex h-11 w-11 items-center justify-center rounded-xl text-2xl transition ${
                  emoji === em ? "bg-blue-100 ring-2 ring-[#2B7DE9]" : "bg-slate-100"
                }`}
              >
                {em}
              </button>
            ))}
          </div>
        </div>

        <label className="block">
          <span className="rotulo">Nome</span>
          <input className="campo py-3" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Reserva de emergência" required />
          {!caixinha && !nome && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {sugestoes.map((s) => (
                <button key={s} type="button" onClick={() => setNome(s)} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
                  {s}
                </button>
              ))}
            </div>
          )}
        </label>

        <div>
          <p className="rotulo">De quem é</p>
          <div className="flex flex-wrap gap-2">
            <Chip ativo={dono === "empresa"} onClick={() => setDono("empresa")}>
              Empresa
            </Chip>
            {pessoas.map((p) => (
              <Chip key={p.id} ativo={dono === String(p.id)} onClick={() => setDono(String(p.id))}>
                Pessoal – {p.nome}
              </Chip>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="rotulo">Meta (opcional)</span>
            <input
              className="campo py-3"
              inputMode="numeric"
              placeholder="R$ 0,00"
              value={meta}
              onChange={(e) => setMeta(mascaraValor(e.target.value))}
            />
          </label>
          <label>
            <span className="rotulo">Até quando (opcional)</span>
            <input type="date" className="campo py-3" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
          </label>
        </div>

        {erro && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</p>}

        <button type="submit" disabled={salvando} className="btn-primario w-full justify-center py-3.5 text-base">
          {salvando && <Loader2 size={18} className="animate-spin" />}
          {caixinha ? "Salvar" : "Criar caixinha"}
        </button>
      </form>
    </Modal>
  );
}
