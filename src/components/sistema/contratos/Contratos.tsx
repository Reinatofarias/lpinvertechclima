"use client";

import { Cabecalho } from "../ui";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import BotaoExcluir from "../BotaoExcluir";
import { CalendarPlus, FileDown, FileSignature, Loader2, Pencil, Plus, Receipt, Search, X } from "lucide-react";
import type { Cliente } from "@/lib/sistema/clientes";
import { dataBR, dinheiro, hojeISO, mascaraDeNumero, mascaraValor, rotuloMesLongo, valorDaMascara } from "@/lib/sistema/formato";
import { Carregando, Chip, ErroApi, Modal, SemBanco, api, lerQuemLancou, salvarQuemLancou } from "../financeiro/comum";
import { gerarPdfPmoc, type DadosPmoc } from "@/lib/sistema/pmocPdf";
import { usePessoas } from "../usePessoas";

interface Contrato {
  id: number;
  cliente_id: number;
  cliente_nome: string;
  cliente_telefone: string | null;
  nome: string;
  valor_mensal: number;
  dia_vencimento: number;
  inicio: string;
  fim: string | null;
  periodicidade_meses: number;
  proxima_visita: string | null;
  responsavel_tecnico: string | null;
  observacao: string | null;
  ativo: boolean;
  qtd_equipamentos: number;
  cobranca_id: number | null;
  cobranca_status: string | null;
  ultima_visita: string | null;
}

const maisDias = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString("sv-SE");
};

const PERIODOS: Record<number, string> = { 1: "Mensal", 2: "Bimestral", 3: "Trimestral", 6: "Semestral", 12: "Anual" };

export default function Contratos() {
  const router = useRouter();
  const pessoas = usePessoas();
  const mes = hojeISO().slice(0, 7);
  const [dados, setDados] = useState<Contrato[] | null>(null);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [rodada, setRodada] = useState(0);
  const [form, setForm] = useState<Contrato | "novo" | null>(null);
  const [gerando, setGerando] = useState(false);
  const [quem, setQuem] = useState(() => lerQuemLancou());
  const [aviso, setAviso] = useState("");
  const [relatorio, setRelatorio] = useState<Contrato | null>(null);
  const [visitando, setVisitando] = useState<number | null>(null);
  const recarregar = useCallback(() => setRodada((r) => r + 1), []);

  useEffect(() => {
    api<{ contratos: Contrato[] }>(`/api/sis/contratos?mes=${mes}`)
      .then((j) => setDados(j.contratos))
      .catch((e) => setErro(e instanceof ErroApi ? e : new ErroApi("Erro inesperado.", 500)));
  }, [mes, rodada]);

  const ativos = (dados ?? []).filter((k) => k.ativo);
  const faltaCobrar = ativos.filter((k) => !k.cobranca_id && k.valor_mensal > 0 && k.inicio.slice(0, 7) <= mes && (!k.fim || k.fim.slice(0, 7) >= mes));
  const receitaMensal = ativos.reduce((a, k) => a + k.valor_mensal, 0);

  async function gerarCobrancas() {
    if (!quem) return setAviso("Toque em quem está lançando antes.");
    setGerando(true);
    try {
      const r = await api<{ criadas: number }>("/api/sis/contratos/cobrancas", { method: "POST", body: JSON.stringify({ mes, lancado_por_id: Number(quem) }) });
      salvarQuemLancou(quem);
      setAviso(`${r.criadas} mensalidade(s) lançada(s) como "a receber" no Financeiro.`);
      recarregar();
    } finally {
      setGerando(false);
    }
  }

  async function gerarVisita(k: Contrato) {
    setVisitando(k.id);
    try {
      const quando = k.proxima_visita ? new Date(`${k.proxima_visita}T08:00:00`).toISOString() : null;
      const r = await api<{ ordem_id: number }>(`/api/sis/contratos/${k.id}/visita`, { method: "POST", body: JSON.stringify({ agendado_para: quando }) });
      router.push(`/sistema/os/${r.ordem_id}`);
    } catch {
      setVisitando(null);
    }
  }

  return (
    <div className="space-y-4">
      <Cabecalho
        titulo="Contratos PMOC"
        descricao={
          dados
            ? `${ativos.length} ${ativos.length === 1 ? "contrato ativo" : "contratos ativos"}, ${dinheiro(receitaMensal)} por mês`
            : "Contratos mensais de manutenção, cobranças e visitas."
        }
        acoes={
          <button onClick={() => setForm("novo")} className="btn-primario">
            <Plus size={16} /> Novo contrato
          </button>
        }
      />

      {faltaCobrar.length > 0 && (
        <div className="cartao space-y-3 border-amber-200 bg-amber-50/60 p-4">
          <p className="text-sm text-slate-700">
            <b>{faltaCobrar.length}</b> mensalidade{faltaCobrar.length > 1 ? "s" : ""} de {rotuloMesLongo(mes)} ainda não lançada
            {faltaCobrar.length > 1 ? "s" : ""} ({dinheiro(faltaCobrar.reduce((a, k) => a + k.valor_mensal, 0))}).
          </p>
          <p className="text-xs text-slate-500">
            {mes >= "2027-01" ? "O sistema lança sozinho todo dia às 7h. Se preferir, lance agora." : "A partir de janeiro de 2027 o sistema lança sozinho. As deste mês, lance por aqui."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {pessoas.filter((p) => p.ativo).map((p) => (
              <Chip key={p.id} ativo={quem === String(p.id)} onClick={() => setQuem(String(p.id))}>
                {p.nome}
              </Chip>
            ))}
            <button onClick={gerarCobrancas} disabled={gerando} className="btn-primario">
              {gerando ? <Loader2 size={15} className="animate-spin" /> : <Receipt size={15} />} Lançar no Financeiro
            </button>
          </div>
        </div>
      )}
      {aviso && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-positivo">{aviso}</p>}

      {erro ? (
        erro.codigo === "SEM_BANCO" ? <SemBanco /> : <div className="cartao p-6 text-sm text-negativo">{erro.message}</div>
      ) : !dados ? (
        <Carregando />
      ) : dados.length === 0 ? (
        <div className="cartao p-8 text-center">
          <FileSignature className="mx-auto text-slate-300" size={32} />
          <p className="mt-2 font-semibold text-slate-800">Nenhum contrato ainda</p>
          <p className="text-sm text-slate-500">Cadastre empresas com manutenção programada: a mensalidade e as visitas ficam organizadas aqui.</p>
        </div>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {dados.map((k) => {
            const hoje = hojeISO();
            const visitaVencida = k.proxima_visita && k.proxima_visita <= hoje;
            return (
              <li key={k.id} className={`cartao p-4 ${k.ativo ? "" : "opacity-50"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/sistema/clientes/${k.cliente_id}`} className="block truncate font-semibold text-tinta">
                      {k.cliente_nome}
                    </Link>
                    <p className="truncate text-xs text-slate-500">
                      {k.nome} · {PERIODOS[k.periodicidade_meses] ?? `a cada ${k.periodicidade_meses} meses`} · {k.qtd_equipamentos} aparelho
                      {k.qtd_equipamentos === 1 ? "" : "s"}
                    </p>
                  </div>
                  <span className="shrink-0 text-lg font-semibold text-tinta">{dinheiro(k.valor_mensal)}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  <span className={visitaVencida ? "font-semibold text-negativo" : "text-slate-600"}>
                    Próxima visita: {k.proxima_visita ? dataBR(k.proxima_visita) : "—"}
                  </span>
                  {k.ativo && k.fim && k.fim <= maisDias(hoje, 30) && (
                    <span className="font-semibold text-negativo">{k.fim < hoje ? "Contrato acabou em" : "Contrato acaba em"} {dataBR(k.fim)}</span>
                  )}
                  {k.ultima_visita && <span className="text-slate-500">Última: {new Date(k.ultima_visita).toLocaleDateString("pt-BR")}</span>}
                  <span
                    className={
                      k.cobranca_status === "pago" ? "text-positivo" : k.cobranca_status === "pendente" ? "text-amber-600" : "text-slate-400"
                    }
                  >
                    Mensalidade do mês: {k.cobranca_status === "pago" ? "paga" : k.cobranca_status === "pendente" ? "a receber" : "não lançada"}
                  </span>
                </div>
                {k.ativo && (
                  <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2">
                    <button onClick={() => gerarVisita(k)} disabled={visitando === k.id} className="btn-primario justify-center">
                      {visitando === k.id ? <Loader2 size={15} className="animate-spin" /> : <CalendarPlus size={15} />} Gerar visita
                    </button>
                    <button onClick={() => setRelatorio(k)} className="btn-secundario px-3" title="Relatório de manutenção em PDF">
                      <FileDown size={15} /> Relatório
                    </button>
                    <button onClick={() => setForm(k)} className="btn-secundario px-3" aria-label="Editar">
                      <Pencil size={15} />
                    </button>
                  </div>
                )}
                {!k.ativo && (
                  <button onClick={() => setForm(k)} className="mt-2 text-xs text-slate-500 underline">
                    Editar / reativar
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {relatorio && <ModalRelatorio contrato={relatorio} onFechar={() => setRelatorio(null)} />}
      {form && <FormContrato contrato={form === "novo" ? null : form} onFechar={() => setForm(null)} onSalvo={() => { setForm(null); recarregar(); }} />}
    </div>
  );
}

function ModalRelatorio({ contrato, onFechar }: { contrato: Contrato; onFechar: () => void }) {
  const [de, setDe] = useState(() => maisDias(hojeISO(), -365));
  const [ate, setAte] = useState(hojeISO);
  const [erro, setErro] = useState("");
  const [gerando, setGerando] = useState(false);

  async function gerar() {
    setErro("");
    setGerando(true);
    try {
      const d = await api<DadosPmoc>(`/api/sis/contratos/${contrato.id}/relatorio?de=${de}&ate=${ate}`);
      await gerarPdfPmoc(d, de, ate);
      onFechar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível gerar.");
      setGerando(false);
    }
  }

  return (
    <Modal titulo="Relatório de manutenção" onFechar={onFechar} largura="max-w-md">
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          {contrato.cliente_nome}: aparelhos, visitas concluídas no período, o que foi feito, observações do técnico e espaço para assinaturas.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="rotulo">De</span>
            <input type="date" className="campo" value={de} onChange={(e) => setDe(e.target.value)} />
          </label>
          <label>
            <span className="rotulo">Até</span>
            <input type="date" className="campo" value={ate} onChange={(e) => setAte(e.target.value)} />
          </label>
        </div>
        {!contrato.responsavel_tecnico && <p className="text-xs text-alerta">Este contrato está sem responsável técnico. Preencha em Editar para sair no relatório.</p>}
        {erro && <p className="text-sm text-negativo">{erro}</p>}
        <button onClick={gerar} disabled={gerando} className="btn-primario min-h-12 w-full">
          {gerando ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />} Baixar PDF
        </button>
      </div>
    </Modal>
  );
}

function FormContrato({ contrato, onFechar, onSalvo }: { contrato: Contrato | null; onFechar: () => void; onSalvo: () => void }) {
  const [clienteId, setClienteId] = useState<number | null>(contrato?.cliente_id ?? null);
  const [clienteNome, setClienteNome] = useState(contrato?.cliente_nome ?? "");
  const [busca, setBusca] = useState("");
  const [res, setRes] = useState<Cliente[]>([]);
  const [f, setF] = useState(() => ({
    nome: contrato?.nome ?? "PMOC",
    valor: mascaraDeNumero(contrato?.valor_mensal ?? null),
    dia: String(contrato?.dia_vencimento ?? 10),
    inicio: contrato?.inicio ?? hojeISO(),
    fim: contrato?.fim ?? "",
    periodicidade: String(contrato?.periodicidade_meses ?? 1),
    proxima: contrato?.proxima_visita ?? "",
    rt: contrato?.responsavel_tecnico ?? "",
    obs: contrato?.observacao ?? "",
    ativo: contrato?.ativo ?? true,
  }));
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (clienteId || busca.trim().length < 2) return;
    const t = setTimeout(() => api<{ clientes: Cliente[] }>(`/api/sis/clientes?busca=${encodeURIComponent(busca)}`).then((j) => setRes(j.clientes.slice(0, 6))), 250);
    return () => clearTimeout(t);
  }, [busca, clienteId]);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setSalvando(true);
    const corpo = {
      cliente_id: clienteId,
      nome: f.nome,
      valor_mensal: valorDaMascara(f.valor),
      dia_vencimento: Number(f.dia),
      inicio: f.inicio,
      fim: f.fim || null,
      periodicidade_meses: Number(f.periodicidade),
      proxima_visita: f.proxima || null,
      responsavel_tecnico: f.rt,
      observacao: f.obs,
      ativo: f.ativo,
    };
    try {
      if (contrato) await api(`/api/sis/contratos/${contrato.id}`, { method: "PUT", body: JSON.stringify(corpo) });
      else await api("/api/sis/contratos", { method: "POST", body: JSON.stringify(corpo) });
      onSalvo();
    } catch (er) {
      setErro(er instanceof Error ? er.message : "Erro.");
      setSalvando(false);
    }
  }

  return (
    <Modal titulo={contrato ? "Editar contrato" : "Novo contrato"} onFechar={onFechar}>
      <form onSubmit={salvar} className="space-y-4">
        <div>
          <span className="rotulo">Cliente</span>
          {clienteId ? (
            <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3">
              <span className="font-semibold text-tinta">{clienteNome}</span>
              {!contrato && (
                <button type="button" onClick={() => setClienteId(null)} className="p-1 text-slate-400" aria-label="Trocar">
                  <X size={16} />
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input className="campo pl-9" placeholder="Buscar cliente (cadastre antes em Clientes)" value={busca} onChange={(e) => setBusca(e.target.value)} />
              </div>
              {res.length > 0 && (
                <ul className="mt-1 divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {res.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setClienteId(c.id);
                          setClienteNome(c.nome);
                          setF((x) => ({ ...x, nome: x.nome === "PMOC" ? `PMOC ${c.nome}` : x.nome }));
                        }}
                        className="w-full px-3 py-2 text-left text-sm"
                      >
                        {c.nome} <span className="text-xs text-slate-500">{c.bairro ?? ""}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
        <label className="block">
          <span className="rotulo">Nome do contrato</span>
          <input className="campo" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="rotulo">Mensalidade (R$)</span>
            <input className="campo" inputMode="numeric" value={f.valor} onChange={(e) => setF({ ...f, valor: mascaraValor(e.target.value) })} placeholder="0,00" />
          </label>
          <div>
            <span className="rotulo">Vence todo dia</span>
            <div className="flex flex-wrap gap-1.5">
              {["5", "10", "15", "20", "25"].map((d) => (
                <Chip key={d} ativo={f.dia === d} onClick={() => setF({ ...f, dia: d })}>
                  {d}
                </Chip>
              ))}
            </div>
          </div>
        </div>
        <div>
          <span className="rotulo">Visitas</span>
          <div className="flex flex-wrap gap-2">
            {Object.entries(PERIODOS).map(([m, n]) => (
              <Chip key={m} ativo={f.periodicidade === m} onClick={() => setF({ ...f, periodicidade: m })}>
                {n}
              </Chip>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <label>
            <span className="rotulo">Início</span>
            <input type="date" className="campo" value={f.inicio} onChange={(e) => setF({ ...f, inicio: e.target.value })} />
          </label>
          <label>
            <span className="rotulo">Fim (opcional)</span>
            <input type="date" className="campo" value={f.fim} onChange={(e) => setF({ ...f, fim: e.target.value })} />
          </label>
          <label>
            <span className="rotulo">Próxima visita</span>
            <input type="date" className="campo" value={f.proxima} onChange={(e) => setF({ ...f, proxima: e.target.value })} />
          </label>
        </div>
        <label className="block">
          <span className="rotulo">Responsável técnico (opcional)</span>
          <input className="campo" value={f.rt} onChange={(e) => setF({ ...f, rt: e.target.value })} placeholder="Nome e registro do RT do PMOC" />
        </label>
        <label className="block">
          <span className="rotulo">Observação</span>
          <textarea className="campo min-h-[56px]" value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} />
        </label>
        {contrato && (
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} /> Contrato ativo
          </label>
        )}
        {erro && <p className="text-sm text-negativo">{erro}</p>}
        <button disabled={salvando} className="btn-primario w-full justify-center py-3.5 text-base">
          {salvando && <Loader2 size={18} className="animate-spin" />} Salvar contrato
        </button>
        {contrato && (
          <BotaoExcluir
            url={`/api/sis/contratos/${contrato.id}`}
            rotulo="Excluir contrato"
            aviso="Apaga o contrato e as cobranças ainda não pagas. O que já foi recebido continua no Financeiro."
            onExcluido={onSalvo}
          />
        )}
      </form>
    </Modal>
  );
}
