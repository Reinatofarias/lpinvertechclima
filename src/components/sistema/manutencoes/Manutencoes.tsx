"use client";

import { Cabecalho } from "../ui";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BellRing, CalendarPlus, Check, ChevronDown, Loader2, MessageCircle, Pencil, RotateCcw, Sparkles, Undo2 } from "lucide-react";
import { linkWhatsapp } from "@/lib/sistema/clientes";
import { dataBR, hojeISO } from "@/lib/sistema/formato";
import {
  MSG_LEMBRETE_PADRAO,
  agruparPorCliente,
  montarMensagem,
  type ClienteLembrete,
  type LinhaLembrete,
} from "@/lib/sistema/lembretes";
import { Carregando, ErroApi, SemBanco, api } from "../financeiro/comum";

const PRAZOS = [
  { dias: 7, nome: "Próximos 7 dias" },
  { dias: 30, nome: "30 dias" },
  { dias: 60, nome: "60 dias" },
];

function addDias(iso: string, n: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export default function Manutencoes() {
  const [dias, setDias] = useState(30);
  const [dados, setDados] = useState<{ linhas: LinhaLembrete[]; semData: Array<{ cliente_id: number; cliente_nome: string; qtd: number }>; programados: Array<{ cliente_id: number; cliente_nome: string; proxima: string; ultima: string }> } | null>(null);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [rodada, setRodada] = useState(0);
  const [modelo, setModelo] = useState(MSG_LEMBRETE_PADRAO);
  const [editando, setEditando] = useState(false);
  const [verAvisados, setVerAvisados] = useState(false);
  const [verSemData, setVerSemData] = useState(false);
  const [verProgramados, setVerProgramados] = useState(true);
  const recarregar = useCallback(() => setRodada((r) => r + 1), []);

  useEffect(() => {
    let ativo = true;
    api<typeof dados>(`/api/sis/lembretes?dias=${dias}`)
      .then((j) => {
        if (!ativo) return;
        setDados(j);
        setErro(null);
      })
      .catch((e) => ativo && setErro(e instanceof ErroApi ? e : new ErroApi("Erro inesperado.", 500)));
    return () => {
      ativo = false;
    };
  }, [dias, rodada]);

  useEffect(() => {
    api<{ valores: Record<string, string> }>("/api/sis/config")
      .then((j) => j.valores.msg_lembrete && setModelo(j.valores.msg_lembrete))
      .catch(() => {});
  }, []);

  const hoje = hojeISO();
  const semana = addDias(hoje, 7);
  const grupos = useMemo(() => {
    const todos = agruparPorCliente(dados?.linhas ?? []);
    // avisado recentemente = nos últimos 15 dias
    const recente = (c: ClienteLembrete) => c.avisadoEm && c.avisadoEm >= addDias(hoje, -15);
    const pendentes = todos.filter((c) => !recente(c));
    return {
      atrasados: pendentes.filter((c) => c.proxima < hoje),
      semana: pendentes.filter((c) => c.proxima >= hoje && c.proxima <= semana),
      depois: pendentes.filter((c) => c.proxima > semana),
      avisados: todos.filter(recente),
    };
  }, [dados, hoje, semana]);

  async function salvarModelo() {
    await api("/api/sis/config", { method: "PUT", body: JSON.stringify({ chave: "msg_lembrete", valor: modelo }) });
    setEditando(false);
  }

  return (
    <div className="space-y-5">
      <Cabecalho
        titulo="Lembretes de limpeza"
        descricao="Serviço concluído entra aqui sozinho. Quando chegar a hora, mande o lembrete pelo WhatsApp com um toque."
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex max-w-full gap-0.5 rounded-lg border border-linha bg-white p-0.5">
          {PRAZOS.map((p) => (
            <button
              key={p.dias}
              onClick={() => setDias(p.dias)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${dias === p.dias ? "bg-marca-suave text-marca-tinta" : "text-slate-600"}`}
            >
              {p.nome}
            </button>
          ))}
        </div>
        <button onClick={() => setEditando(!editando)} className="btn-secundario">
          <Pencil size={15} /> Mensagem
        </button>
      </div>

      {editando && (
        <div className="cartao space-y-3 p-4">
          <p className="text-sm text-slate-600">
            Use <b>{"{nome}"}</b>, <b>{"{data}"}</b> (última limpeza) e <b>{"{aparelhos}"}</b> que o sistema troca sozinho.
          </p>
          <textarea className="campo min-h-[160px]" value={modelo} onChange={(e) => setModelo(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <button onClick={salvarModelo} className="btn-primario">
              <Check size={15} /> Salvar mensagem
            </button>
            <button onClick={() => setModelo(MSG_LEMBRETE_PADRAO)} className="btn-secundario">
              <RotateCcw size={15} /> Voltar ao texto padrão
            </button>
          </div>
        </div>
      )}

      {erro ? (
        erro.codigo === "SEM_BANCO" ? <SemBanco /> : <div className="cartao p-6 text-sm text-negativo">{erro.message}</div>
      ) : !dados ? (
        <Carregando />
      ) : (
        <>
          <Grupo titulo="Atrasadas" cor="text-negativo" itens={grupos.atrasados} modelo={modelo} onMudou={recarregar} />
          <Grupo titulo="Vencem esta semana" cor="text-amber-600" itens={grupos.semana} modelo={modelo} onMudou={recarregar} />
          <Grupo titulo="Vencem depois" cor="text-slate-700" itens={grupos.depois} modelo={modelo} onMudou={recarregar} />

          {grupos.atrasados.length + grupos.semana.length + grupos.depois.length === 0 && (
            <div className="cartao p-8 text-center">
              <Sparkles className="mx-auto text-emerald-500" />
              <p className="mt-2 font-semibold text-slate-800">Ninguém para lembrar agora</p>
              <p className="text-sm text-slate-500">Os clientes já atendidos estão na lista abaixo e sobem para cá quando a limpeza estiver perto de vencer.</p>
            </div>
          )}

          {grupos.avisados.length > 0 && (
            <div>
              <button onClick={() => setVerAvisados(!verAvisados)} className="flex items-center gap-1 text-sm font-semibold text-slate-500">
                <ChevronDown size={16} className={verAvisados ? "rotate-180" : ""} /> Já avisados ({grupos.avisados.length})
              </button>
              {verAvisados && (
                <div className="mt-2">
                  <Grupo titulo="" cor="" itens={grupos.avisados} modelo={modelo} onMudou={recarregar} />
                </div>
              )}
            </div>
          )}

          {dados.programados.length > 0 && (
            <div className="cartao p-4">
              <button onClick={() => setVerProgramados(!verProgramados)} className="flex w-full items-center justify-between text-left">
                <span>
                  <span className="block font-semibold text-slate-800">Já programados ({dados.programados.length})</span>
                  <span className="text-sm text-slate-500">Clientes atendidos, com a data em que a próxima limpeza vence.</span>
                </span>
                <ChevronDown size={18} className={`shrink-0 text-slate-400 ${verProgramados ? "rotate-180" : ""}`} />
              </button>
              {verProgramados && (
                <ul className="mt-3 divide-y divide-slate-100 text-sm">
                  {dados.programados.map((c) => (
                    <li key={c.cliente_id}>
                      <Link href={`/sistema/clientes/${c.cliente_id}`} className="flex justify-between gap-3 py-2.5">
                        <span className="min-w-0 truncate font-medium text-slate-800">{c.cliente_nome}</span>
                        <span className="shrink-0 text-slate-500">
                          feito {dataBR(c.ultima).slice(0, 5)} · vence <b className="font-semibold text-slate-700">{dataBR(c.proxima)}</b>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {dados.semData.length > 0 && (
            <div className="cartao p-4">
              <button onClick={() => setVerSemData(!verSemData)} className="flex w-full items-center justify-between text-left">
                <span>
                  <span className="block font-semibold text-slate-800">Aparelhos sem data de limpeza</span>
                  <span className="text-sm text-slate-500">
                    {dados.semData.length} cliente{dados.semData.length > 1 ? "s" : ""}. Complete a data para entrarem nos lembretes.
                  </span>
                </span>
                <ChevronDown size={18} className={`shrink-0 text-slate-400 ${verSemData ? "rotate-180" : ""}`} />
              </button>
              {verSemData && (
                <ul className="mt-3 divide-y divide-slate-100 text-sm">
                  {dados.semData.map((c) => (
                    <li key={c.cliente_id}>
                      <Link href={`/sistema/clientes/${c.cliente_id}`} className="flex justify-between py-2.5">
                        <span className="font-medium text-slate-800">{c.cliente_nome}</span>
                        <span className="text-slate-500">
                          {c.qtd} aparelho{c.qtd > 1 ? "s" : ""}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Grupo({
  titulo,
  cor,
  itens,
  modelo,
  onMudou,
}: {
  titulo: string;
  cor: string;
  itens: ClienteLembrete[];
  modelo: string;
  onMudou: () => void;
}) {
  if (!itens.length) return null;
  return (
    <section>
      {titulo && (
        <h2 className={`mb-2 text-lg font-semibold ${cor}`}>
          {titulo} <span className="text-sm font-normal text-slate-400">({itens.length})</span>
        </h2>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        {itens.map((c) => (
          <CartaoLembrete key={c.cliente_id} c={c} modelo={modelo} onMudou={onMudou} />
        ))}
      </div>
    </section>
  );
}

function CartaoLembrete({ c, modelo, onMudou }: { c: ClienteLembrete; modelo: string; onMudou: () => void }) {
  const [registrar, setRegistrar] = useState(false);
  const [data, setData] = useState(hojeISO);
  const [salvando, setSalvando] = useState(false);
  const hoje = hojeISO();
  const atrasado = c.proxima < hoje;
  const ids = c.aparelhos.map((a) => a.id);

  async function avisei() {
    await api("/api/sis/lembretes/enviado", { method: "POST", body: JSON.stringify({ equipamento_ids: ids }) }).catch(() => {});
    setTimeout(onMudou, 600);
  }
  async function desfazer() {
    await api("/api/sis/lembretes/enviado", { method: "POST", body: JSON.stringify({ equipamento_ids: ids, desfazer: true }) });
    onMudou();
  }
  async function limpezaFeita() {
    setSalvando(true);
    try {
      await api("/api/sis/lembretes/limpeza", { method: "POST", body: JSON.stringify({ equipamento_ids: ids, data }) });
      onMudou();
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="cartao p-4">
      <div className="flex items-start justify-between gap-3">
        <Link href={`/sistema/clientes/${c.cliente_id}`} className="min-w-0">
          <p className="truncate font-semibold text-tinta">{c.cliente_nome}</p>
          <p className="text-xs text-slate-500">
            {[c.telefone, c.bairro].filter(Boolean).join(" · ")}
          </p>
        </Link>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
            atrasado ? "bg-red-50 text-negativo" : "bg-amber-50 text-alerta"
          }`}
        >
          {atrasado ? "Venceu" : "Vence"} {dataBR(c.proxima).slice(0, 5)}
        </span>
      </div>
      <ul className="mt-2 space-y-0.5 text-sm text-slate-600">
        {c.aparelhos.map((a) => (
          <li key={a.id} className="flex justify-between gap-2">
            <span className="truncate">{a.nome}</span>
            <span className="shrink-0 text-xs text-slate-400">última {a.ultima ? dataBR(a.ultima) : "—"}</span>
          </li>
        ))}
      </ul>

      {c.avisadoEm && (
        <p className="mt-2 flex items-center gap-1 text-xs font-medium text-positivo">
          <BellRing size={13} /> Avisado em {dataBR(c.avisadoEm)}
          <button onClick={desfazer} className="ml-2 inline-flex items-center gap-0.5 text-slate-400 underline">
            <Undo2 size={12} /> desfazer
          </button>
        </p>
      )}

      {registrar ? (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-xl bg-slate-50 p-3">
          <label className="flex-1">
            <span className="rotulo">Data da limpeza</span>
            <input type="date" className="campo" value={data} onChange={(e) => setData(e.target.value)} />
          </label>
          <button onClick={limpezaFeita} disabled={salvando} className="btn-primario py-2.5">
            {salvando ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Salvar
          </button>
          <button onClick={() => setRegistrar(false)} className="btn-secundario py-2.5">
            Cancelar
          </button>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2">
          <a
            href={linkWhatsapp(c.telefone, montarMensagem(modelo, c))}
            target="_blank"
            rel="noopener noreferrer"
            onClick={avisei}
            className={`btn-primario ${c.telefone ? "" : "pointer-events-none opacity-50"}`}
          >
            <MessageCircle size={18} /> {c.avisadoEm ? "Lembrar de novo" : "Lembrar no WhatsApp"}
          </a>
          <Link
            href={`/sistema/os/nova?cliente=${c.cliente_id}&tipo=${encodeURIComponent("Higienização")}&equip=${ids.join(",")}`}
            className="btn-secundario flex-col gap-0.5 px-2.5 text-[11px]"
            title="Criar orçamento de higienização"
          >
            <CalendarPlus size={16} /> Agendar
          </Link>
          <button onClick={() => setRegistrar(true)} className="btn-secundario flex-col gap-0.5 px-2.5 text-[11px]" title="Já fez a limpeza">
            <Check size={16} /> Já fez
          </button>
        </div>
      )}
      {!c.telefone && <p className="mt-1 text-xs text-red-500">Cliente sem telefone cadastrado.</p>}
    </div>
  );
}
