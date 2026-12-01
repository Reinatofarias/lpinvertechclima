"use client";

import { useState } from "react";
import { Eye, EyeOff, Loader2, LogIn } from "lucide-react";

export default function LoginForm() {
  const [usuario, setUsuario] = useState("@invertechpalmas");
  const [senha, setSenha] = useState("");
  const [ver, setVer] = useState(false);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setCarregando(true);
    try {
      const r = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usuario, senha }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErro(j.erro ?? "Não foi possível entrar.");
        setCarregando(false);
        return;
      }
      window.location.href = "/sistema/financeiro";
    } catch {
      setErro("Sem conexão. Tente de novo.");
      setCarregando(false);
    }
  }

  return (
    <form onSubmit={entrar} className="space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-slate-700">Usuário</span>
        <input
          className="campo mt-1"
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          required
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-slate-700">Senha</span>
        <div className="relative mt-1">
          <input
            className="campo pr-10"
            type={ver ? "text" : "password"}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            autoComplete="current-password"
            autoFocus
            required
          />
          <button
            type="button"
            onClick={() => setVer(!ver)}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
            aria-label={ver ? "Esconder senha" : "Mostrar senha"}
          >
            {ver ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </label>
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      <button type="submit" disabled={carregando} className="btn-primario w-full justify-center py-2.5">
        {carregando ? <Loader2 size={18} className="animate-spin" /> : <LogIn size={18} />}
        Entrar
      </button>
    </form>
  );
}
