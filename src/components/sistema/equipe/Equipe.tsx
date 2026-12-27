"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, KeyRound, Loader2, Plus, ShieldCheck, Star, UserPlus, Users, Wrench } from "lucide-react";
import { GOOGLE_REVIEWS_URL } from "@/lib/constants";
import { MARCA } from "@/lib/sistema/marca";
import type { Pessoa } from "@/lib/sistema/tipos";
import { Carregando, Chip, Modal, api } from "../financeiro/comum";
import AjustesPix from "./AjustesPix";
import AjustesGoogleAds from "./AjustesGoogleAds";
import InstalarApp from "../InstalarApp";
import Notificacoes from "../Notificacoes";
import BotaoExcluir from "../BotaoExcluir";
import { Abas, Cabecalho, Painel } from "../ui";
import { useSessao } from "../sessao";

type Membro = Pessoa & { tecnico: boolean; comissao_pct: number; telefone: string | null };

interface Usuario {
  id: number;
  login: string;
  nome: string;
  papel: "admin" | "tecnico";
  pessoa_id: number | null;
  pessoa_nome: string | null;
  ativo: boolean;
  ultimo_acesso: string | null;
}

type Aba = "acessos" | "equipe" | "geral";

export default function Equipe() {
  const [aba, setAba] = useState<Aba>("acessos");
  const [pessoas, setPessoas] = useState<Membro[] | null>(null);
  const [rodada, setRodada] = useState(0);
  const recarregar = useCallback(() => setRodada((r) => r + 1), []);

  useEffect(() => {
    api<{ pessoas: Membro[] }>("/api/fin/cadastros").then((j) => setPessoas(j.pessoas));
  }, [rodada]);

  return (
    <div className="mx-auto max-w-3xl">
      <Cabecalho titulo="Equipe e ajustes" descricao="Quem acessa o sistema, quem faz os serviços e as configurações gerais." />
      <Abas
        abas={[
          { id: "acessos", nome: "Acessos ao sistema", icone: KeyRound },
          { id: "equipe", nome: "Equipe e comissão", icone: Users },
          { id: "geral", nome: "Geral", icone: Wrench },
        ]}
        ativa={aba}
        onChange={setAba}
      />
      {aba === "acessos" && <Acessos pessoas={pessoas ?? []} />}
      {aba === "equipe" && <EquipeComissao pessoas={pessoas} recarregar={recarregar} />}
      {aba === "geral" && <Geral />}
    </div>
  );
}

// ---------------- Acessos ----------------

function Acessos({ pessoas }: { pessoas: Membro[] }) {
  const [lista, setLista] = useState<{ usuarios: Usuario[]; principal: string } | null>(null);
  const [rodada, setRodada] = useState(0);
  const [form, setForm] = useState<null | "novo" | Usuario>(null);
  const eu = useSessao();

  useEffect(() => {
    api<{ usuarios: Usuario[]; principal: string }>("/api/sis/usuarios").then(setLista);
  }, [rodada]);

  const salvo = () => {
    setForm(null);
    setRodada((r) => r + 1);
  };

  return (
    <div className="space-y-5">
      <Painel
        titulo="Quem pode entrar"
        descricao="Cada pessoa entra com o próprio login. O perfil define o que ela vê."
        acao={
          <button onClick={() => setForm("novo")} className="btn-primario min-h-9">
            <UserPlus size={16} /> Novo acesso
          </button>
        }
        semPadding
      >
        {!lista ? (
          <Carregando />
        ) : (
          <ul>
            <li className="linha-lista">
              <ShieldCheck size={18} className="shrink-0 text-slate-400" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-tinta">{MARCA.nome}</p>
                <p className="text-xs text-slate-500">@{lista.principal} · login principal, senha definida na Vercel</p>
              </div>
              <span className="selo selo-marca">Administrador</span>
            </li>
            {lista.usuarios.map((u) => (
              <li key={u.id} className={`linha-lista ${u.ativo ? "" : "opacity-60"}`}>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                  {u.nome
                    .split(" ")
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join("")
                    .toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-tinta">
                    {u.nome} {u.login === eu.login && <span className="font-normal text-slate-500">(você)</span>}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    @{u.login}
                    {u.pessoa_nome ? ` · técnico ${u.pessoa_nome}` : ""}
                    {u.ultimo_acesso ? ` · último acesso ${new Date(u.ultimo_acesso).toLocaleDateString("pt-BR")}` : " · ainda não entrou"}
                  </p>
                </div>
                {!u.ativo ? (
                  <span className="selo selo-neutro">Desativado</span>
                ) : (
                  <span className={`selo ${u.papel === "admin" ? "selo-marca" : "selo-neutro"}`}>{u.papel === "admin" ? "Administrador" : "Técnico"}</span>
                )}
                <button onClick={() => setForm(u)} className="btn-fantasma min-h-9 px-2.5 text-sm">
                  Editar
                </button>
              </li>
            ))}
            {lista.usuarios.length === 0 && (
              <li className="px-5 py-6 text-sm text-slate-500">
                Ninguém além do login principal ainda. Crie um acesso para cada técnico ou sócio.
              </li>
            )}
          </ul>
        )}
      </Painel>

      <div className="grid gap-3 sm:grid-cols-2">
        <Perfil
          titulo="Administrador"
          itens={["Tudo do técnico", "Financeiro, caixinhas e relatórios", "Contratos, resultados e comissões", "Criar acessos e excluir registros"]}
        />
        <Perfil
          titulo="Técnico"
          itens={["Início com os serviços dele", "Agenda, lembretes, clientes e estoque", "Orçamento, fotos, assinatura e concluir serviço", "Não vê dinheiro da empresa nem exclui nada"]}
        />
      </div>

      {form && <FormUsuario usuario={form === "novo" ? null : form} pessoas={pessoas} onFechar={() => setForm(null)} onSalvo={salvo} />}
    </div>
  );
}

function Perfil({ titulo, itens }: { titulo: string; itens: string[] }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 p-4">
      <p className="text-sm font-semibold text-tinta">{titulo}</p>
      <ul className="mt-2 space-y-1 text-sm text-slate-600">
        {itens.map((i) => (
          <li key={i} className="flex gap-2">
            <Check size={15} className="mt-0.5 shrink-0 text-slate-400" /> {i}
          </li>
        ))}
      </ul>
    </div>
  );
}

function FormUsuario({
  usuario,
  pessoas,
  onFechar,
  onSalvo,
}: {
  usuario: Usuario | null;
  pessoas: Membro[];
  onFechar: () => void;
  onSalvo: () => void;
}) {
  const [nome, setNome] = useState(usuario?.nome ?? "");
  const [login, setLogin] = useState(usuario?.login ?? "");
  const [senha, setSenha] = useState("");
  const [papel, setPapel] = useState<"admin" | "tecnico">(usuario?.papel ?? "tecnico");
  const [pessoa, setPessoa] = useState<string>(usuario?.pessoa_id ? String(usuario.pessoa_id) : "");
  const [ativo, setAtivo] = useState(usuario?.ativo ?? true);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  // sugere o login a partir do nome
  const sugerido = nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .split(/\s+/)[0]
    ?.replace(/[^a-z0-9._-]/g, "");

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setSalvando(true);
    try {
      // "criar na equipe": cadastra a pessoa com o mesmo nome e já liga ao acesso
      let pessoaId: string | null = pessoa || null;
      if (pessoa === "nova") {
        const r = await api<{ id: number }>("/api/fin/cadastros", { method: "POST", body: JSON.stringify({ entidade: "pessoa", nome }) });
        pessoaId = String(r.id);
      }
      if (usuario) {
        await api(`/api/sis/usuarios/${usuario.id}`, {
          method: "PATCH",
          body: JSON.stringify({ nome, papel, pessoa_id: pessoaId, ativo, ...(senha ? { senha } : {}) }),
        });
      } else {
        await api("/api/sis/usuarios", {
          method: "POST",
          body: JSON.stringify({ nome, login: login || sugerido, senha, papel, pessoa_id: pessoaId }),
        });
      }
      onSalvo();
    } catch (er) {
      setErro(er instanceof Error ? er.message : "Erro ao salvar.");
      setSalvando(false);
    }
  }

  const tecnicos = pessoas.filter((p) => p.ativo);

  return (
    <Modal titulo={usuario ? `Acesso de ${usuario.nome}` : "Novo acesso"} onFechar={onFechar} largura="max-w-lg">
      <form onSubmit={salvar} className="space-y-4">
        <label className="block">
          <span className="rotulo">Nome</span>
          <input className="campo" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Diogo Almeida" required autoFocus={!usuario} />
        </label>
        <label className="block">
          <span className="rotulo">Login</span>
          <div className="flex items-center rounded-lg border border-slate-300 bg-white focus-within:border-marca">
            <span className="pl-3 text-slate-400">@</span>
            <input
              className="min-w-0 flex-1 bg-transparent px-1 py-2.5 text-base outline-none disabled:text-slate-500 sm:py-2 sm:text-sm"
              value={usuario ? usuario.login : login}
              onChange={(e) => setLogin(e.target.value.toLowerCase().replace(/\s/g, ""))}
              placeholder={sugerido || "diogo"}
              disabled={Boolean(usuario)}
              autoCapitalize="none"
              autoCorrect="off"
            />
          </div>
          <span className="ajuda">{usuario ? "O login não muda. Para trocar, crie outro acesso." : "É o que a pessoa digita para entrar. Sem espaço."}</span>
        </label>
        <label className="block">
          <span className="rotulo">{usuario ? "Nova senha (deixe vazio para manter)" : "Senha inicial"}</span>
          <input
            className="campo"
            type="text"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            placeholder="Mínimo de 6 caracteres"
            required={!usuario}
            minLength={usuario && !senha ? undefined : 6}
            autoComplete="off"
          />
          <span className="ajuda">Passe para a pessoa. Ela pode trocar depois em Minha conta.</span>
        </label>

        <div>
          <span className="rotulo">Perfil</span>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                { v: "tecnico", n: "Técnico", d: "Agenda, clientes e serviços. Sem financeiro." },
                { v: "admin", n: "Administrador", d: "Acesso total, inclusive dinheiro e acessos." },
              ] as const
            ).map((o) => (
              <button
                type="button"
                key={o.v}
                onClick={() => setPapel(o.v)}
                aria-pressed={papel === o.v}
                className={`rounded-lg border p-3 text-left transition-colors ${papel === o.v ? "border-marca bg-marca-suave" : "border-slate-300 hover:border-slate-400"}`}
              >
                <span className="block text-sm font-medium text-tinta">{o.n}</span>
                <span className="block text-xs text-slate-500">{o.d}</span>
              </button>
            ))}
          </div>
        </div>

        <label className="block">
          <span className="rotulo">Na equipe, essa pessoa é</span>
          <select className="campo" value={pessoa} onChange={(e) => setPessoa(e.target.value)}>
            <option value="">Não está na lista da equipe</option>
            <option value="nova">Criar na equipe com este nome</option>
            {tecnicos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
          <span className="ajuda">Ligando ao nome da equipe, o técnico vê os serviços dele e aparece como quem lançou.</span>
        </label>

        {usuario && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} className="h-4 w-4 accent-marca" />
            Acesso ativo (desmarque para bloquear a entrada na hora)
          </label>
        )}

        {erro && <p className="text-sm text-negativo">{erro}</p>}
        <button disabled={salvando} className="btn-primario w-full">
          {salvando && <Loader2 size={16} className="animate-spin" />} {usuario ? "Salvar alterações" : "Criar acesso"}
        </button>
        {usuario && (
          <BotaoExcluir
            url={`/api/sis/usuarios/${usuario.id}`}
            rotulo="Excluir este acesso"
            aviso="A pessoa não consegue mais entrar. O que ela lançou continua no sistema."
            onExcluido={onSalvo}
          />
        )}
      </form>
    </Modal>
  );
}

// ---------------- Equipe e comissão ----------------

function EquipeComissao({ pessoas, recarregar }: { pessoas: Membro[] | null; recarregar: () => void }) {
  const [novo, setNovo] = useState("");

  async function adicionar(e: React.FormEvent) {
    e.preventDefault();
    if (!novo.trim()) return;
    await api("/api/fin/cadastros", { method: "POST", body: JSON.stringify({ entidade: "pessoa", nome: novo }) });
    setNovo("");
    recarregar();
  }

  return (
    <Painel
      titulo="Equipe"
      descricao="Quem lança no sistema e quem faz os serviços. A comissão de cada um é calculada sobre a parte dele em cada serviço concluído."
      semPadding
    >
      {!pessoas ? (
        <Carregando />
      ) : (
        <ul>
          {pessoas.map((p) => (
            <LinhaMembro key={p.id} p={p} onMudou={recarregar} />
          ))}
        </ul>
      )}
      <form onSubmit={adicionar} className="flex gap-2 border-t border-linha p-4 sm:px-5">
        <input className="campo" placeholder="Nome de quem entrou na equipe" value={novo} onChange={(e) => setNovo(e.target.value)} />
        <button className="btn-secundario shrink-0">
          <Plus size={16} /> Adicionar
        </button>
      </form>
    </Painel>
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
    <li className={`flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-linha px-4 py-3 last:border-b-0 sm:px-5 ${p.ativo ? "" : "opacity-55"}`}>
      <span className="min-w-32 flex-1 text-sm font-medium text-tinta">{p.nome}</span>
      <Chip ativo={p.tecnico} onClick={() => patch({ tecnico: !p.tecnico })}>
        {p.tecnico ? "Faz serviços" : "Não faz serviços"}
      </Chip>
      <label className="flex items-center gap-1.5 text-sm text-slate-600">
        Comissão
        <input
          className="campo w-16 py-1.5 text-center"
          inputMode="decimal"
          value={pct}
          onChange={(e) => setPct(e.target.value)}
          onBlur={() => Number(pct.replace(",", ".")) !== p.comissao_pct && patch({ comissao_pct: pct })}
        />
        %
      </label>
      {salvando && <Loader2 size={14} className="animate-spin text-slate-400" />}
      <button
        onClick={async () => {
          await api("/api/fin/cadastros", { method: "PATCH", body: JSON.stringify({ entidade: "pessoa", id: p.id, ativo: !p.ativo }) });
          onMudou();
        }}
        className="btn-fantasma min-h-9 px-2.5 text-sm"
      >
        {p.ativo ? "Desativar" : "Reativar"}
      </button>
    </li>
  );
}

// ---------------- Geral ----------------

function Geral() {
  const [link, setLink] = useState("");
  const [linkSalvo, setLinkSalvo] = useState(false);

  useEffect(() => {
    api<{ valores: Record<string, string> }>("/api/sis/config").then((j) => setLink(j.valores.link_avaliacao_google ?? ""));
  }, []);

  async function salvarLink() {
    await api("/api/sis/config", { method: "PUT", body: JSON.stringify({ chave: "link_avaliacao_google", valor: link }) });
    setLinkSalvo(true);
    setTimeout(() => setLinkSalvo(false), 2000);
  }

  return (
    <div className="space-y-5">
      <Painel titulo="Link das avaliações no Google" icone={Star}>
        <p className="text-sm text-slate-500">
          Vai na mensagem &ldquo;Pedir avaliação&rdquo;. Vazio, usamos o link do site. Para pegar o link: no Google, procure a empresa,
          toque em &ldquo;Pedir avaliações&rdquo; e cole aqui.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input className="campo" placeholder={GOOGLE_REVIEWS_URL} value={link} onChange={(e) => setLink(e.target.value)} />
          <button onClick={salvarLink} className="btn-secundario shrink-0">
            <Check size={15} /> {linkSalvo ? "Salvo" : "Salvar link"}
          </button>
        </div>
      </Painel>

      <AjustesPix />
      <AjustesGoogleAds />
      <Notificacoes />

      <Painel titulo="Aplicativo no celular">
        <InstalarApp variante="cartao" />
      </Painel>
    </div>
  );
}
