import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  SESSION_DAYS,
  USUARIO_PADRAO,
  criarToken,
  iguais,
  normalizarUsuario,
  senhaConfigurada,
  sessaoPrincipal,
  type Sessao,
} from "@/lib/sistema/auth";
import { banco } from "@/lib/sistema/db";
import { contarTentativa, limparTentativas } from "@/lib/sistema/tentativas";
import { entrarComUsuario } from "@/lib/sistema/usuarios";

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
  const login = normalizarUsuario(body.usuario ?? "");
  const senha = body.senha ?? "";
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "sem-ip";

  // Bloqueio por excesso de erros. Se o banco falhar, o login principal continua funcionando.
  try {
    const espera = await contarTentativa(await banco(), login, ip);
    if (espera) {
      return NextResponse.json(
        { erro: `Muitas tentativas com senha errada. Espere ${espera} ${espera === 1 ? "minuto" : "minutos"} e tente de novo.` },
        { status: 429 },
      );
    }
  } catch (e) {
    console.error("[login] contagem de tentativas", e);
  }

  let sessao: Sessao | null = null;
  if (iguais(login, USUARIO_PADRAO)) {
    // login principal da empresa (senha da Vercel)
    if (iguais(senha, process.env.FINANCEIRO_SENHA ?? "")) sessao = sessaoPrincipal();
  } else if (login && senha) {
    try {
      sessao = await entrarComUsuario(await banco(), login, senha);
    } catch {
      return NextResponse.json({ erro: "Não foi possível conferir o login agora. Tente de novo." }, { status: 503 });
    }
  }

  if (!sessao) {
    // pequena espera para dificultar tentativas em série
    await new Promise((r) => setTimeout(r, 700));
    return NextResponse.json({ erro: "Usuário ou senha incorretos." }, { status: 401 });
  }

  try {
    await limparTentativas(await banco(), login, ip);
  } catch {}
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await criarToken(sessao), {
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
