import "server-only";
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type postgres from "postgres";
import { normalizarUsuario, type Papel, type Sessao } from "./auth";

const scrypt = promisify(scryptCb) as (s: string, salt: Buffer, n: number) => Promise<Buffer>;
type Sql = ReturnType<typeof postgres>;

export async function gerarHash(senha: string): Promise<string> {
  const salt = randomBytes(16);
  const h = await scrypt(senha, salt, 32);
  return `scrypt$${salt.toString("base64")}$${h.toString("base64")}`;
}

export async function conferirSenha(senha: string, guardado: string): Promise<boolean> {
  const [alg, s, h] = guardado.split("$");
  if (alg !== "scrypt" || !s || !h) return false;
  const esperado = Buffer.from(h, "base64");
  const calc = await scrypt(senha, Buffer.from(s, "base64"), esperado.length);
  return calc.length === esperado.length && timingSafeEqual(calc, esperado);
}

export function validarLogin(login: string): string | null {
  const l = normalizarUsuario(login);
  if (!/^[a-z0-9._-]{3,30}$/.test(l)) return "O login deve ter de 3 a 30 letras, números, ponto, hífen ou sublinhado, sem espaço.";
  return null;
}

export function validarSenha(senha: unknown): string | null {
  if (typeof senha !== "string" || senha.length < 6) return "A senha precisa ter pelo menos 6 caracteres.";
  if (senha.length > 100) return "Senha longa demais.";
  return null;
}

interface LinhaUsuario {
  id: number;
  login: string;
  nome: string;
  senha_hash: string;
  papel: Papel;
  pessoa_id: number | null;
  ativo: boolean;
}

export async function entrarComUsuario(db: Sql, login: string, senha: string): Promise<Sessao | null> {
  const [u] = await db<LinhaUsuario[]>`select * from usuarios where login = ${normalizarUsuario(login)} and ativo`;
  if (!u || !(await conferirSenha(senha, u.senha_hash))) return null;
  await db`update usuarios set ultimo_acesso = now() where id = ${u.id}`;
  return { id: u.id, papel: u.papel, nome: u.nome, login: u.login, pessoaId: u.pessoa_id };
}

/** Relê o usuário no banco: perfil trocado ou acesso desativado valem na hora. */
export async function atualizarSessao(db: Sql, s: Sessao): Promise<Sessao | null> {
  if (s.id === 0) return s;
  const [u] = await db<LinhaUsuario[]>`select id, login, nome, papel, pessoa_id, ativo from usuarios where id = ${s.id}`;
  if (!u || !u.ativo) return null;
  return { id: u.id, papel: u.papel, nome: u.nome, login: u.login, pessoaId: u.pessoa_id };
}
