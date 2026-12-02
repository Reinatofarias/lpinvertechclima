import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";

// POST /api/sis/lembretes/enviado { equipamento_ids: number[], desfazer?: boolean }
// Marca (ou desmarca) que o cliente foi avisado hoje.
export async function POST(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const ids = (Array.isArray(b.equipamento_ids) ? b.equipamento_ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 100);
  if (!ids.length) return NextResponse.json({ erro: "Nenhum aparelho." }, { status: 400 });
  try {
    const db = await banco();
    if (b.desfazer === true) await db`update equipamentos set lembrete_enviado_em = null where id = any(${ids})`;
    else await db`update equipamentos set lembrete_enviado_em = (now() at time zone 'America/Araguaina')::date where id = any(${ids})`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
