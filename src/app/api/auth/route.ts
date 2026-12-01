import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  SESSION_DAYS,
  USUARIO_PADRAO,
  criarToken,
  iguais,
  normalizarUsuario,
  senhaConfigurada,
} from "@/lib/sistema/auth";

// POST /api/auth  → entrar
export async function POST(request: Request) {
  if (!senhaConfigurada()) {
    return NextResponse.json(
      { erro: "A senha do sistema ainda não foi configurada na Vercel (FINANCEIRO_SENHA)." },
      { status: 503 },
    );
  }
  let body: { usuario?: string; senha?: string } = {};
  try {
    body = await request.json();
  } catch {}
  const usuarioOk = iguais(normalizarUsuario(body.usuario ?? ""), USUARIO_PADRAO);
  const senhaOk = iguais(body.senha ?? "", process.env.FINANCEIRO_SENHA ?? "");

  if (!usuarioOk || !senhaOk) {
    // pequena espera para dificultar tentativas em série
    await new Promise((r) => setTimeout(r, 700));
    return NextResponse.json({ erro: "Usuário ou senha incorretos." }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await criarToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
  return res;
}

// DELETE /api/auth  → sair
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
