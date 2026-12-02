import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";

type Ctx = { params: Promise<{ id: string }> };

// GET /api/sis/fotos/:id → a imagem
export async function GET(_r: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return new NextResponse(null, { status: 404 });
  try {
    const db = await banco();
    const [f] = await db<{ mime: string; dados: Buffer }[]>`select mime, dados from ordem_fotos where id = ${id}`;
    if (!f) return new NextResponse(null, { status: 404 });
    return new NextResponse(new Uint8Array(f.dados), {
      headers: { "Content-Type": f.mime, "Cache-Control": "private, max-age=86400" },
    });
  } catch (e) {
    return erroBanco(e);
  }
}

// DELETE /api/sis/fotos/:id (não apaga depois do recibo assinado)
export async function DELETE(_r: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erro: "Foto inválida." }, { status: 400 });
  try {
    const db = await banco();
    const [f] = await db<{ assinado: string | null }[]>`
      select o.recibo_assinado_em as assinado from ordem_fotos f join ordens o on o.id = f.ordem_id where f.id = ${id}`;
    if (f?.assinado) return NextResponse.json({ erro: "O recibo já foi assinado; as fotos ficam guardadas." }, { status: 409 });
    await db`delete from ordem_fotos where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
