"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, Plus, Star } from "lucide-react";
import { GOOGLE_REVIEWS_URL } from "@/lib/constants";
import type { Pessoa } from "@/lib/sistema/tipos";
import { Carregando, Chip, api } from "../financeiro/comum";
import InstalarApp from "../InstalarApp";
import Notificacoes from "../Notificacoes";

type Membro = Pessoa & { tecnico: boolean; comissao_pct: number; telefone: string | null };

export default function Equipe() {
  const [pessoas, setPessoas] = useState<Membro[] | null>(null);
  const [rodada, setRodada] = useState(0);
  const [novo, setNovo] = useState("");
  const [link, setLink] = useState("");
  const [linkSalvo, setLinkSalvo] = useState(false);
  const recarregar = useCallback(() => setRodada((r) => r + 1), []);

  useEffect(() => {
    api<{ pessoas: Membro[] }>("/api/fin/cadastros").then((j) => setPessoas(j.pessoas));
  }, [rodada]);
  useEffect(() => {
    api<{ valores: Record<string, string> }>("/api/sis/config").then((j) => setLink(j.valores.link_avaliacao_google ?? ""));
  }, []);

  async function adicionar(e: React.FormEvent) {
    e.preventDefault();
    if (!novo.trim()) return;
    await api("/api/fin/cadastros", { method: "POST", body: JSON.stringify({ entidade: "pessoa", nome: novo }) });
    setNovo("");
    recarregar();
  }

  async function salvarLink() {
    await api("/api/sis/config", { method: "PUT", body: JSON.stringify({ chave: "link_avaliacao_google", valor: link }) });
    setLinkSalvo(true);
    setTimeout(() => setLinkSalvo(false), 2000);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#2B7DE9]">Invertech Palmas</p>
        <h1 className="font-outfit text-2xl font-bold text-slate-900 sm:text-3xl">Equipe e ajustes</h1>
      </div>

      <div className="cartao p-4 sm:p-5">
        <h2 className="font-outfit font-semibold text-slate-900">Equipe</h2>
        <p className="text-sm text-slate-500">Quem lança no sistema e quem faz os serviços. A comissão é calculada sobre o valor de cada serviço concluído.</p>
        {!pessoas ? (
          <Carregando />
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {pessoas.map((p) => (
              <LinhaMembro key={p.id} p={p} onMudou={recarregar} />
            ))}
          </ul>
        )}
        <form onSubmit={adicionar} className="mt-3 flex gap-2">
          <input className="campo" placeholder="Nome de quem entrou na equipe" value={novo} onChange={(e) => setNovo(e.target.value)} />
          <button className="btn-primario px-3" aria-label="Adicionar">
            <Plus size={16} />
          </button>
        </form>
      </div>

      <div className="cartao space-y-3 p-4 sm:p-5">
        <h2 className="flex items-center gap-2 font-outfit font-semibold text-slate-900">
          <Star size={17} className="text-amber-500" /> Link das avaliações no Google
        </h2>
        <p className="text-sm text-slate-500">
          Vai na mensagem &ldquo;Pedir avaliação&rdquo;. Se ficar vazio, usamos o link que já está no site. Para pegar o link certo: no Google, procure a
          Invertech, toque em &ldquo;Pedir avaliações&rdquo; ou &ldquo;Compartilhar formulário de avaliação&rdquo; e cole aqui.
        </p>
        <input className="campo" placeholder={GOOGLE_REVIEWS_URL} value={link} onChange={(e) => setLink(e.target.value)} />
        <button onClick={salvarLink} className="btn-secundario">
          <Check size={15} /> {linkSalvo ? "Salvo!" : "Salvar link"}
        </button>
      </div>

      <Notificacoes />

      <div>
        <h2 className="mb-2 font-outfit font-semibold text-slate-900">Aplicativo no celular</h2>
        <InstalarApp variante="cartao" />
      </div>
    </div>
  );
}

function LinhaMembro({ p, onMudou }: { p: Membro; onMudou: () => void }) {
  const [pct, setPct] = useState(String(p.comissao_pct ?? 0).replace(".", ","));
  const [salvando, setSalvando] = useState(false);

  async function patch(corpo: Record<string, unknown>) {
    setSalvando(true);
    try {
      await api("/api/sis/equipe", { method: "PATCH", body: JSON.stringify({ id: p.id, ...corpo }) });
      onMudou();
    } finally {
      setSalvando(false);
    }
  }

  return (
    <li className={`py-3 ${p.ativo ? "" : "opacity-50"}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-slate-900">{p.nome}</span>
        <div className="flex items-center gap-2">
          {salvando && <Loader2 size={14} className="animate-spin text-slate-400" />}
          <button
            onClick={async () => {
              await api("/api/fin/cadastros", { method: "PATCH", body: JSON.stringify({ entidade: "pessoa", id: p.id, ativo: !p.ativo }) });
              onMudou();
            }}
            className="text-xs text-slate-500 underline"
          >
            {p.ativo ? "Desativar" : "Reativar"}
          </button>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Chip ativo={p.tecnico} onClick={() => patch({ tecnico: !p.tecnico })}>
          {p.tecnico ? "✓ Faz serviços" : "Não faz serviços"}
        </Chip>
        <label className="flex items-center gap-1.5 text-sm text-slate-600">
          Comissão
          <input
            className="campo w-20 py-1.5 text-center"
            inputMode="decimal"
            value={pct}
            onChange={(e) => setPct(e.target.value)}
            onBlur={() => Number(pct.replace(",", ".")) !== p.comissao_pct && patch({ comissao_pct: pct })}
          />
          %
        </label>
      </div>
    </li>
  );
}
