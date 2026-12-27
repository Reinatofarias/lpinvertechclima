"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Pencil, Plus, Users } from "lucide-react";
import { dinheiro } from "@/lib/sistema/formato";
import type { Ordem } from "@/lib/sistema/ordens";
import { dividirValor, partesValidas } from "@/lib/sistema/tecnicos";
import { Chip, Modal, api } from "../financeiro/comum";
import { useSessao } from "../sessao";
import type { usePessoas } from "../usePessoas";

type PessoaLista = ReturnType<typeof usePessoas>;

/** Escolha de um ou mais técnicos. O administrador também cadastra alguém novo por aqui. */
export function SeletorTecnicos({ pessoas, valor, onChange }: { pessoas: PessoaLista; valor: number[]; onChange: (ids: number[]) => void }) {
  const { admin } = useSessao();
  const [extras, setExtras] = useState<Array<{ id: number; nome: string }>>([]);
  const [nome, setNome] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const lista = [
    ...pessoas.filter((p) => (p.ativo && p.tecnico !== false) || valor.includes(p.id)),
    ...extras.filter((e) => !pessoas.some((p) => p.id === e.id)),
  ];

  async function adicionar() {
    const n = (nome ?? "").trim();
    if (!n) return setNome(null);
    // já está na lista: só marca
    const igual = lista.find((p) => p.nome.toLowerCase() === n.toLowerCase());
    if (igual) {
      if (!valor.includes(igual.id)) onChange([...valor, igual.id]);
      return setNome(null);
    }
    setSalvando(true);
    setErro("");
    try {
      const r = await api<{ id: number }>("/api/fin/cadastros", { method: "POST", body: JSON.stringify({ entidade: "pessoa", nome: n }) });
      setExtras((x) => [...x, { id: r.id, nome: n }]);
      onChange([...valor, r.id]);
      setNome(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível adicionar.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div>
      <span className="rotulo">Técnicos (pode marcar mais de um)</span>
      <div className="flex flex-wrap items-center gap-2">
        {lista.map((p) => (
          <Chip key={p.id} ativo={valor.includes(p.id)} onClick={() => onChange(valor.includes(p.id) ? valor.filter((i) => i !== p.id) : [...valor, p.id])}>
            {p.nome}
          </Chip>
        ))}
        {admin && nome === null && (
          <button type="button" onClick={() => setNome("")} className="chip border-dashed text-marca">
            <Plus size={13} className="-mt-0.5 mr-1 inline" /> Novo técnico
          </button>
        )}
      </div>
      {nome !== null && (
        <div className="mt-2 flex gap-2">
          <input
            className="campo"
            placeholder="Nome do técnico"
            aria-label="Nome do técnico"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                adicionar();
              }
            }}
            autoFocus
          />
          <button type="button" onClick={adicionar} disabled={salvando} className="btn-secundario shrink-0">
            {salvando ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Adicionar
          </button>
        </div>
      )}
      {erro && <p className="mt-1 text-sm text-negativo">{erro}</p>}
    </div>
  );
}

interface Conflito {
  id: number;
  tipo_servico: string;
  agendado_para: string;
  cliente: string;
  tecnicos: string;
}

/** Aviso (não impede) quando algum dos técnicos já tem serviço perto desse horário. */
export function AvisoConflito({ data, hora, tecnicos, ignorar }: { data: string; hora: string; tecnicos: number[]; ignorar?: number }) {
  const chave = data && hora && tecnicos.length ? `${data}T${hora}|${tecnicos.join(",")}` : "";
  const [achados, setAchados] = useState<{ chave: string; lista: Conflito[] }>({ chave: "", lista: [] });

  useEffect(() => {
    if (!chave) return;
    let ativo = true;
    const t = setTimeout(() => {
      const [quando, ids] = chave.split("|");
      const d = new Date(`${quando}:00`);
      if (isNaN(d.getTime())) return;
      const q = new URLSearchParams({ quando: d.toISOString(), tecnicos: ids, ignorar: String(ignorar ?? 0) });
      api<{ conflitos: Conflito[] }>(`/api/sis/ordens/conflitos?${q}`)
        .then((j) => ativo && setAchados({ chave, lista: j.conflitos }))
        .catch(() => {});
    }, 300);
    return () => {
      ativo = false;
      clearTimeout(t);
    };
  }, [chave, ignorar]);

  if (!chave || achados.chave !== chave || !achados.lista.length) return null;
  return (
    <div className="rounded-lg bg-amber-50 p-3 text-sm text-alerta" role="status">
      <p className="font-medium">Atenção: já tem serviço perto desse horário</p>
      <ul className="mt-1 space-y-0.5">
        {achados.lista.map((c) => (
          <li key={c.id}>
            {new Date(c.agendado_para).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · {c.tecnicos} ·{" "}
            <Link href={`/sistema/os/${c.id}`} target="_blank" className="underline">
              {c.tipo_servico} de {c.cliente}
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs">Você pode salvar mesmo assim.</p>
    </div>
  );
}

/** Quem fez o serviço, a parte de cada um e a comissão. */
export function CartaoTecnicos({ ordem, pessoas, onMudou }: { ordem: Ordem; pessoas: PessoaLista; onMudou: () => void }) {
  const { admin } = useSessao();
  const [aberto, setAberto] = useState(false);
  const concluido = ordem.status === "concluido";
  const pode = ordem.status !== "cancelado" && (admin || !concluido);
  const partes = dividirValor(ordem.valor_total, ordem.tecnicos.map((t) => t.parte_pct));

  return (
    <div className="cartao p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold">
          <Users size={16} className="text-slate-400" /> Técnicos
        </h2>
        {pode && (
          <button onClick={() => setAberto(true)} className="inline-flex items-center gap-1 text-sm font-medium text-marca">
            <Pencil size={14} /> {ordem.tecnicos.length ? "Alterar" : "Escolher"}
          </button>
        )}
      </div>
      {ordem.tecnicos.length === 0 ? (
        <p className="mt-1 text-sm text-slate-500">Ninguém escolhido ainda.</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {ordem.tecnicos.map((t, i) => (
            <li key={t.id} className="flex items-center justify-between gap-3 py-2">
              <span className="font-medium text-slate-800">{t.nome}</span>
              {admin && (
                <span className="text-right text-slate-600">
                  <span className="valor font-medium text-tinta">{dinheiro(concluido ? (t.valor_parte ?? 0) : partes[i])}</span>
                  {ordem.tecnicos.length > 1 && (
                    <span className="text-xs text-slate-500"> · {t.parte_pct === null ? "por igual" : `${String(t.parte_pct).replace(".", ",")}%`}</span>
                  )}
                  {concluido && (t.comissao_pct ?? 0) > 0 && (
                    <span className="block text-xs text-slate-500">
                      comissão {dinheiro(t.comissao_valor ?? 0)} ({String(t.comissao_pct).replace(".", ",")}%)
                    </span>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {aberto && (
        <ModalTecnicos
          ordem={ordem}
          pessoas={pessoas}
          onFechar={() => setAberto(false)}
          onSalvo={() => {
            setAberto(false);
            onMudou();
          }}
        />
      )}
    </div>
  );
}

const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));

function ModalTecnicos({ ordem, pessoas, onFechar, onSalvo }: { ordem: Ordem; pessoas: PessoaLista; onFechar: () => void; onSalvo: () => void }) {
  const { admin } = useSessao();
  const [ids, setIds] = useState(ordem.tecnicos.map((t) => t.id));
  const [igual, setIgual] = useState(ordem.tecnicos.every((t) => t.parte_pct === null));
  const [pcts, setPcts] = useState<Record<number, string>>(() =>
    Object.fromEntries(ordem.tecnicos.filter((t) => t.parte_pct !== null).map((t) => [t.id, String(t.parte_pct).replace(".", ",")])),
  );
  const [nomes, setNomes] = useState<Record<number, string>>({});
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  const partes = ids.map((i) => (igual || ids.length < 2 ? null : num(pcts[i] ?? "")));
  const valido = partesValidas(partes);
  const valores = valido ? dividirValor(ordem.valor_total, partes) : [];
  const nome = (i: number) => pessoas.find((p) => p.id === i)?.nome ?? ordem.tecnicos.find((t) => t.id === i)?.nome ?? nomes[i] ?? "Novo técnico";

  // técnico cadastrado agora ainda não está na lista de pessoas: busca o nome
  useEffect(() => {
    if (!ids.some((i) => !pessoas.some((p) => p.id === i))) return;
    let ativo = true;
    api<{ pessoas: Array<{ id: number; nome: string }> }>("/api/fin/cadastros")
      .then((j) => ativo && setNomes(Object.fromEntries(j.pessoas.map((p) => [p.id, p.nome]))))
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [ids, pessoas]);

  async function salvar() {
    setErro("");
    if (!valido) return setErro("As partes precisam somar 100%.");
    setSalvando(true);
    try {
      // o técnico só escolhe quem vai; a divisão é do administrador
      const corpo = admin ? { tecnicos: ids.map((id, i) => ({ id, parte: partes[i] })) } : { tecnico_ids: ids };
      await api(`/api/sis/ordens/${ordem.id}`, { method: "PATCH", body: JSON.stringify({ acao: "tecnicos", ...corpo }) });
      onSalvo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao salvar.");
      setSalvando(false);
    }
  }

  return (
    <Modal titulo="Técnicos do serviço" onFechar={onFechar} largura="max-w-md">
      <div className="space-y-4">
        <SeletorTecnicos pessoas={pessoas} valor={ids} onChange={setIds} />
        {admin && ids.length > 1 && (
          <div>
            <span className="rotulo">Como dividir {dinheiro(ordem.valor_total)}</span>
            <div className="flex flex-wrap gap-2">
              <Chip ativo={igual} onClick={() => setIgual(true)}>
                Por igual
              </Chip>
              <Chip ativo={!igual} onClick={() => setIgual(false)}>
                Escolher a parte de cada um
              </Chip>
            </div>
            <ul className="mt-3 space-y-2">
              {ids.map((i, k) => (
                <li key={i} className="flex items-center gap-3 text-sm">
                  <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{nome(i)}</span>
                  {!igual && (
                    <span className="flex items-center gap-1 text-slate-500">
                      <input
                        className="campo w-20 py-1.5 text-center"
                        inputMode="decimal"
                        aria-label={`Parte de ${nome(i)} em %`}
                        value={pcts[i] ?? ""}
                        onChange={(e) => setPcts((x) => ({ ...x, [i]: e.target.value }))}
                      />
                      %
                    </span>
                  )}
                  <span className="valor w-24 text-right text-tinta">{valido ? dinheiro(valores[k]) : "—"}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {admin && ordem.status === "concluido" && (
          <p className="text-xs text-slate-500">Este serviço já foi concluído: ao salvar, o valor e a comissão de cada um são refeitos em Resultados.</p>
        )}
        {erro && <p className="text-sm text-negativo">{erro}</p>}
        <button onClick={salvar} disabled={salvando} className="btn-primario min-h-12 w-full">
          {salvando && <Loader2 size={16} className="animate-spin" />} Salvar
        </button>
      </div>
    </Modal>
  );
}
