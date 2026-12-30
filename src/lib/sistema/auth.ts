// ============================================
// Sistema Invertech — sessão de login
// Funciona tanto no proxy quanto nas rotas (usa só Web Crypto).
// ============================================

import { MARCA } from "./marca";

export const SESSION_COOKIE = "invertech_sessao";
export const SESSION_DAYS = 7;

/** Usuário padrão do sistema. Aceita "invertechpalmas" ou "@invertechpalmas". */
export const USUARIO_PADRAO = MARCA.usuario;
export const USUARIO_NOME = MARCA.nome;

export function normalizarUsuario(u: string): string {
  return u.trim().toLowerCase().replace(/^@/, "").replace(/\s+/g, "");
}

function segredo(): string | null {
  const s = process.env.SESSION_SECRET || process.env.FINANCEIRO_SENHA;
  return s ? `${s}::invertech-sistema` : null;
}

export function senhaConfigurada(): boolean {
  return Boolean(process.env.FINANCEIRO_SENHA);
}

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array {
  const pad = s.length % 4 ? "=".repeat(4 - (s.length % 4)) : "";
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function chave(sec: string) {
  return crypto.subtle.importKey("raw", enc.encode(sec), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

/** Comparação em tempo constante. */
export function iguais(a: string, b: string): boolean {
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  let diff = ab.length ^ bb.length;
  const n = Math.max(ab.length, bb.length);
  for (let i = 0; i < n; i++) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

export type Papel = "admin" | "tecnico";

/** Quem está logado. id 0 = login principal da empresa (dono, acesso total). */
export interface Sessao {
  id: number;
  papel: Papel;
  nome: string;
  login: string;
  pessoaId: number | null;
}

export async function criarToken(s: Sessao): Promise<string> {
  const sec = segredo();
  if (!sec) throw new Error("Senha do sistema não configurada");
  const payload = { ...s, exp: Date.now() + SESSION_DAYS * 864e5 };
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await chave(sec), enc.encode(body)));
  return `${body}.${b64url(sig)}`;
}

/** Lê e confere o cookie de sessão. Não consulta o banco (serve no proxy). */
export async function lerToken(token: string | undefined | null): Promise<Sessao | null> {
  if (!token) return null;
  const sec = segredo();
  if (!sec) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await chave(sec), fromB64url(sig) as BufferSource, enc.encode(body));
    if (!ok) return null;
    const p = JSON.parse(new TextDecoder().decode(fromB64url(body)));
    if (typeof p.exp !== "number" || p.exp <= Date.now()) return null;
    // sessões antigas (antes dos usuários) eram só do login principal
    if (typeof p.id !== "number") return p.u === USUARIO_PADRAO ? sessaoPrincipal() : null;
    return { id: p.id, papel: p.papel === "tecnico" ? "tecnico" : "admin", nome: String(p.nome ?? ""), login: String(p.login ?? ""), pessoaId: p.pessoaId ?? null };
  } catch {
    return null;
  }
}

export function sessaoPrincipal(): Sessao {
  return { id: 0, papel: "admin", nome: USUARIO_NOME, login: USUARIO_PADRAO, pessoaId: null };
}

export async function tokenValido(token: string | undefined | null): Promise<boolean> {
  return (await lerToken(token)) !== null;
}

// ---------- O que cada perfil pode abrir ----------

/** Telas e APIs só de administrador. */
const SO_ADMIN = [
  "/sistema/financeiro",
  "/sistema/contratos",
  "/sistema/resultados",
  "/sistema/equipe",
  "/api/fin",
  "/api/sis/contratos",
  "/api/sis/resultados",
  "/api/sis/acertos",
  "/api/sis/equipe",
  "/api/sis/usuarios",
  "/api/sis/google-ads",
];
/** Exceções que o técnico precisa ler (lista de técnicos, mensagens configuradas). */
const TECNICO_LE = ["/api/fin/cadastros", "/api/sis/config"];
/** O que o técnico pode excluir. */
const TECNICO_EXCLUI = ["/api/sis/fotos/", "/api/sis/push"];

export function podeAcessar(papel: Papel, caminho: string, metodo = "GET"): boolean {
  if (papel === "admin") return true;
  const dentro = (base: string) => caminho === base || caminho.startsWith(base + "/") || caminho.startsWith(base + "?");
  if (metodo === "GET" && TECNICO_LE.some(dentro)) return true;
  if (SO_ADMIN.some(dentro)) return false;
  if (caminho.startsWith("/api/sis/config") && metodo !== "GET") return false;
  // kits de materiais: técnico usa, só o administrador cria e muda
  if (caminho.startsWith("/api/sis/kits") && metodo !== "GET") return false;
  if (metodo === "DELETE" && !TECNICO_EXCLUI.some((b) => caminho.startsWith(b))) return false;
  return true;
}
