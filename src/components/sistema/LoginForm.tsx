"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, Loader2, LogIn } from "lucide-react";

export default function LoginForm() {
  const [usuario, setUsuario] = useState("");

  // lembra o último login usado neste aparelho
  useEffect(() => {
    try {
      const u = localStorage.getItem("sis_ultimo_login");
      if (u) setTimeout(() => setUsuario(u), 0);
    } catch {}
  }, []);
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
      try {
        localStorage.setItem("sis_ultimo_login", usuario.trim());
      } catch {}
      window.location.href = "/sistema";
    } catch {
      setErro("Sem conexão. Tente de novo.");
      setCarregando(false);
    }
  }

  return (
    <form onSubmit={entrar} className="space-y-4">
      <label className="block">
        <span className="rotulo">Login</span>
        <input
          className="campo"
          value={usuario}
          placeholder="@seulogin"
          autoCorrect="off"
          onChange={(e) => setUsuario(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          required
        />
      </label>
      <label className="block">
        <span className="rotulo">Senha</span>
        <div className="relative">
          <input
            className="campo pr-10"
            type={ver ? "text" : "password"}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            autoComplete="current-password"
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
      {erro && <p className="text-sm text-negativo">{erro}</p>}
      <button type="submit" disabled={carregando} className="btn-primario w-full">
        {carregando ? <Loader2 size={17} className="animate-spin" /> : <LogIn size={17} />}
        Entrar
      </button>
    </form>
  );
}
