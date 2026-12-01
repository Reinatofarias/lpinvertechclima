import "server-only";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE, tokenValido } from "./auth";

/** Confere a sessão dentro da rota (o proxy já confere; isto é a segunda trava). */
export async function exigirSessao(): Promise<NextResponse | null> {
  const jar = await cookies();
  if (await tokenValido(jar.get(SESSION_COOKIE)?.value)) return null;
  return NextResponse.json({ erro: "Sessão expirada. Entre de novo." }, { status: 401 });
}

export function erroBanco(e: unknown): NextResponse {
  if (e instanceof Error && e.message === "SEM_BANCO") {
    return NextResponse.json(
      { erro: "O banco de dados ainda não foi ligado ao projeto na Vercel.", codigo: "SEM_BANCO" },
      { status: 503 },
    );
  }
  console.error("[financeiro]", e);
  return NextResponse.json({ erro: "Erro ao acessar o banco de dados. Tente de novo." }, { status: 500 });
}
