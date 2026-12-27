import { NextResponse } from "next/server";
import { iguais } from "@/lib/sistema/auth";
import { banco } from "@/lib/sistema/db";
import { ARQUIVOS, CHAVE_SENHA_GADS, USUARIO_GADS, csvConversoes, listarConversoes } from "@/lib/sistema/googleAds";

// Arquivos que o Google Ads busca todo dia, um por conversão: qualificado.csv e fechado.csv. Usuário e senha gerados em Equipe e ajustes › Geral.
export async function GET(request: Request, ctx: { params: Promise<{ arquivo: string }> }) {
  const negar = () => new NextResponse("Unauthorized", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Google Ads"' } });
  const auth = request.headers.get("authorization") ?? "";
  if (!auth.startsWith("Basic ")) return negar();
  const { arquivo } = await ctx.params;
  const tipo = (Object.keys(ARQUIVOS) as Array<keyof typeof ARQUIVOS>).find((t) => ARQUIVOS[t] === arquivo);
  if (!tipo) return new NextResponse("Not found", { status: 404 });
  try {
    const db = await banco();
    const [s] = await db<{ valor: string }[]>`select valor from sis_config where chave = ${CHAVE_SENHA_GADS}`;
    const recebido = Buffer.from(auth.slice(6), "base64").toString("utf8");
    if (!s || !iguais(recebido, `${USUARIO_GADS}:${s.valor}`)) return negar();
    return new NextResponse(csvConversoes((await listarConversoes(db)).filter((c) => c.tipo === tipo)), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch (e) {
    console.error("[google ads csv]", e);
    return new NextResponse("Erro", { status: 500 });
  }
}
