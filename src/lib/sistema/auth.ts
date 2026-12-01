// ============================================
// Sistema Invertech — sessão de login
// Funciona tanto no proxy quanto nas rotas (usa só Web Crypto).
// ============================================

export const SESSION_COOKIE = "invertech_sessao";
export const SESSION_DAYS = 7;

/** Usuário padrão do sistema. Aceita "invertechpalmas" ou "@invertechpalmas". */
export const USUARIO_PADRAO = "invertechpalmas";
export const USUARIO_NOME = "Invertech Palmas";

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

export async function criarToken(): Promise<string> {
  const sec = segredo();
  if (!sec) throw new Error("Senha do sistema não configurada");
  const payload = { u: USUARIO_PADRAO, exp: Date.now() + SESSION_DAYS * 864e5 };
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await chave(sec), enc.encode(body)));
  return `${body}.${b64url(sig)}`;
}

export async function tokenValido(token: string | undefined | null): Promise<boolean> {
  if (!token) return false;
  const sec = segredo();
  if (!sec) return false;
  const [body, sig] = token.split(".");
  if (!body || !sig) return false;
  try {
    const ok = await crypto.subtle.verify(
      "HMAC",
      await chave(sec),
      fromB64url(sig) as BufferSource,
      enc.encode(body),
    );
    if (!ok) return false;
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(body)));
    return payload.u === USUARIO_PADRAO && typeof payload.exp === "number" && payload.exp > Date.now();
  } catch {
    return false;
  }
}
