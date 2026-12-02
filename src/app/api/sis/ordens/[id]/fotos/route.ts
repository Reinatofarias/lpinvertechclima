import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/sis/ordens/:id/fotos { etapa: antes|depois|outro, dados: "data:image/jpeg;base64,..." }
// A foto chega já reduzida pelo navegador (até ~1280px).
export async function POST(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erro: "Serviço inválido." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {
    return NextResponse.json({ erro: "Foto inválida." }, { status: 400 });
  }
  const etapa = b.etapa === "depois" ? "depois" : b.etapa === "outro" ? "outro" : "antes";
  const m = typeof b.dados === "string" ? b.dados.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/) : null;
  if (!m) return NextResponse.json({ erro: "Foto inválida." }, { status: 400 });
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.length > 1_500_000) return NextResponse.json({ erro: "Foto grande demais." }, { status: 413 });
  try {
    const db = await banco();
    const [{ n }] = await db<{ n: number }[]>`select count(*)::int as n from ordem_fotos where ordem_id = ${id}`;
    if (n >= 30) return NextResponse.json({ erro: "Limite de 30 fotos por serviço." }, { status: 409 });
    const [row] = await db<{ id: number }[]>`
      insert into ordem_fotos (ordem_id, etapa, mime, dados) values (${id}, ${etapa}, ${m[1]}, ${bytes}) returning id`;
    return NextResponse.json({ ok: true, id: row.id });
  } catch (e) {
    return erroBanco(e);
  }
}
