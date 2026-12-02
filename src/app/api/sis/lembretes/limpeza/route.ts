import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";

// POST /api/sis/lembretes/limpeza { equipamento_ids: number[], data: "AAAA-MM-DD" }
// Registra uma limpeza feita (sem ordem de serviço): atualiza a data e zera o aviso.
export async function POST(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const ids = (Array.isArray(b.equipamento_ids) ? b.equipamento_ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 100);
  const data = typeof b.data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.data) ? b.data : null;
  if (!ids.length || !data) return NextResponse.json({ erro: "Escolha os aparelhos e a data." }, { status: 400 });
  try {
    const db = await banco();
    await db`update equipamentos set ultima_manutencao = ${data}::date, lembrete_enviado_em = null where id = any(${ids})`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
