"use client";

import { useState } from "react";
import { Loader2, LogOut } from "lucide-react";
import { api } from "./financeiro/comum";
import Notificacoes from "./Notificacoes";
import InstalarApp from "./InstalarApp";
import { Aviso, Cabecalho, Painel } from "./ui";
import { useSessao } from "./sessao";

export default function MinhaConta() {
  const eu = useSessao();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [repetir, setRepetir] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function trocar(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (nova !== repetir) return setMsg({ ok: false, texto: "A nova senha e a repetição estão diferentes." });
    setSalvando(true);
    try {
      await api("/api/sis/conta", { method: "POST", body: JSON.stringify({ atual, nova }) });
      setMsg({ ok: true, texto: "Senha trocada. Use a nova senha na próxima vez que entrar." });
      setAtual("");
      setNova("");
      setRepetir("");
    } catch (er) {
      setMsg({ ok: false, texto: er instanceof Error ? er.message : "Erro ao trocar a senha." });
    } finally {
      setSalvando(false);
    }
  }

  async function sair() {
    await fetch("/api/auth", { method: "DELETE" });
    window.location.href = "/login";
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Cabecalho
        titulo="Minha conta"
        descricao={`${eu.nome} · @${eu.login} · ${eu.admin ? "Administrador" : "Técnico"}`}
        acoes={
          <button onClick={sair} className="btn-secundario">
            <LogOut size={16} /> Sair
          </button>
        }
      />

      <Painel titulo="Trocar senha">
        <form onSubmit={trocar} className="space-y-4">
          <label className="block">
            <span className="rotulo">Senha atual</span>
            <input className="campo" type="password" value={atual} onChange={(e) => setAtual(e.target.value)} autoComplete="current-password" required />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="rotulo">Nova senha</span>
              <input className="campo" type="password" value={nova} onChange={(e) => setNova(e.target.value)} minLength={6} autoComplete="new-password" required />
            </label>
            <label className="block">
              <span className="rotulo">Repita a nova senha</span>
              <input className="campo" type="password" value={repetir} onChange={(e) => setRepetir(e.target.value)} minLength={6} autoComplete="new-password" required />
            </label>
          </div>
          {msg && <Aviso tom={msg.ok ? "positivo" : "negativo"}>{msg.texto}</Aviso>}
          <button disabled={salvando} className="btn-primario">
            {salvando && <Loader2 size={16} className="animate-spin" />} Trocar senha
          </button>
        </form>
      </Painel>

      <Notificacoes />

      <Painel titulo="Aplicativo no celular">
        <InstalarApp variante="cartao" />
      </Painel>
    </div>
  );
}
