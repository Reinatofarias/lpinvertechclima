import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { USUARIO_PADRAO, normalizarUsuario } from "@/lib/sistema/auth";
import { gerarHash, validarLogin, validarSenha } from "@/lib/sistema/usuarios";

// GET /api/sis/usuarios → quem tem login (só administrador)
export async function GET() {
  const negado = await exigirSessao();
  if (negado) return negado;
  try {
    const db = await banco();
    const usuarios = await db`
      select u.id, u.login, u.nome, u.papel, u.pessoa_id, u.ativo, u.criado_em, u.ultimo_acesso, p.nome as pessoa_nome
      from usuarios u left join fin_pessoas p on p.id = u.pessoa_id
      order by u.ativo desc, u.nome`;
    return NextResponse.json({ usuarios, principal: USUARIO_PADRAO });
  } catch (e) {
    return erroBanco(e);
  }
}

// POST /api/sis/usuarios { nome, login, senha, papel, pessoa_id }
export async function POST(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const nome = typeof b.nome === "string" ? b.nome.trim().slice(0, 80) : "";
  const login = normalizarUsuario(String(b.login ?? ""));
  if (!nome) return NextResponse.json({ erro: "Informe o nome." }, { status: 400 });
  const erroLogin = validarLogin(login) ?? (login === USUARIO_PADRAO ? "Esse login já é o principal da empresa." : null);
  if (erroLogin) return NextResponse.json({ erro: erroLogin }, { status: 400 });
  const erroSenha = validarSenha(b.senha);
  if (erroSenha) return NextResponse.json({ erro: erroSenha }, { status: 400 });
  const papel = b.papel === "admin" ? "admin" : "tecnico";
  const pessoa = Number(b.pessoa_id) || null;
  try {
    const db = await banco();
    const [existe] = await db`select 1 from usuarios where login = ${login}`;
    if (existe) return NextResponse.json({ erro: "Já existe alguém com esse login." }, { status: 409 });
    const [u] = await db`
      insert into usuarios (login, nome, senha_hash, papel, pessoa_id)
      values (${login}, ${nome}, ${await gerarHash(String(b.senha))}, ${papel}, ${pessoa}) returning id`;
    return NextResponse.json({ ok: true, id: u.id });
  } catch (e) {
    return erroBanco(e);
  }
}
