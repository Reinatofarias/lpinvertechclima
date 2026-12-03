import "server-only";
import { NextResponse } from "next/server";
import { cookies, headers } from "next/headers";
import { SESSION_COOKIE, lerToken, podeAcessar, type Sessao } from "./auth";
import { banco } from "./db";
import { atualizarSessao } from "./usuarios";

/** Sessão atual, conferida no banco (usuário desativado perde o acesso na hora). */
export async function sessaoAtual(): Promise<Sessao | null> {
  const jar = await cookies();
  const s = await lerToken(jar.get(SESSION_COOKIE)?.value);
  if (!s || s.id === 0) return s;
  try {
    return await atualizarSessao(await banco(), s);
  } catch {
    return null;
  }
}

/** Confere a sessão e a permissão dentro da rota (o proxy já confere; isto é a segunda trava). */
export async function exigirSessao(): Promise<NextResponse | null> {
  const s = await sessaoAtual();
  if (!s) return NextResponse.json({ erro: "Sessão expirada. Entre de novo." }, { status: 401 });
  const h = await headers();
  const caminho = h.get("x-sis-caminho");
  if (caminho && !podeAcessar(s.papel, caminho, h.get("x-sis-metodo") ?? "GET")) {
    return NextResponse.json({ erro: "Seu perfil não tem acesso a isso. Fale com o administrador." }, { status: 403 });
  }
  return null;
}

/** Para rotas que precisam saber quem é (ex.: técnico vê os próprios serviços). */
export async function exigirSessaoCom(): Promise<{ negado: NextResponse } | { sessao: Sessao }> {
  const negado = await exigirSessao();
  if (negado) return { negado };
  return { sessao: (await sessaoAtual())! };
}

export function erroBanco(e: unknown): NextResponse {
  if (e instanceof Error && e.message === "SEM_BANCO") {
    return NextResponse.json(
      { erro: "O banco de dados ainda não foi ligado ao projeto na Vercel.", codigo: "SEM_BANCO" },
      { status: 503 },
    );
  }
  console.error("[sistema]", e);
  return NextResponse.json({ erro: "Erro ao acessar o banco de dados. Tente de novo." }, { status: 500 });
}
