import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { ARQUIVOS, CHAVE_SENHA_GADS, CONVERSOES, USUARIO_GADS, listarConversoes } from "@/lib/sistema/googleAds";

// GET /api/sis/google-ads → dados para ligar no Google Ads e o que seria enviado hoje (só administrador)
export async function GET() {
  const negado = await exigirSessao();
  if (negado) return negado;
  try {
    const db = await banco();
    const [s] = await db<{ valor: string }[]>`select valor from sis_config where chave = ${CHAVE_SENHA_GADS}`;
    const cs = await listarConversoes(db);
    return NextResponse.json({
      caminhos: { qualificado: `/api/publico/google-ads/${ARQUIVOS.qualificado}`, fechado: `/api/publico/google-ads/${ARQUIVOS.fechado}` },
      usuario: USUARIO_GADS,
      senha: s?.valor ?? null,
      conversoes: CONVERSOES,
      qualificados: cs.filter((c) => c.tipo === "qualificado").length,
      fechados: cs.filter((c) => c.tipo === "fechado").length,
    });
  } catch (e) {
    return erroBanco(e);
  }
}

// POST { ligar: boolean } → cria uma senha nova (a anterior para de valer) ou desliga
export async function POST(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const b = await request.json().catch(() => ({}));
  try {
    const db = await banco();
    if (b.ligar === true) {
      await db`insert into sis_config (chave, valor) values (${CHAVE_SENHA_GADS}, ${randomBytes(18).toString("base64url")})
        on conflict (chave) do update set valor = excluded.valor`;
    } else {
      await db`delete from sis_config where chave = ${CHAVE_SENHA_GADS}`;
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
