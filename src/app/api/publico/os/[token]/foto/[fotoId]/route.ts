import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";

type Ctx = { params: Promise<{ token: string; fotoId: string }> };

// GET /api/publico/os/:token/foto/:fotoId → só se a foto for daquele serviço
export async function GET(_r: Request, ctx: Ctx) {
  const { token, fotoId } = await ctx.params;
  const id = Number(fotoId);
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token) || !Number.isInteger(id)) return new NextResponse(null, { status: 404 });
  try {
    const db = await banco();
    const [f] = await db<{ mime: string; dados: Buffer }[]>`
      select f.mime, f.dados from ordem_fotos f join ordens o on o.id = f.ordem_id
      where f.id = ${id} and o.token_publico = ${token} and o.status <> 'cancelado'`;
    if (!f) return new NextResponse(null, { status: 404 });
    return new NextResponse(new Uint8Array(f.dados), {
      headers: { "Content-Type": f.mime, "Cache-Control": "private, max-age=86400" },
    });
  } catch {
    return new NextResponse(null, { status: 500 });
  }
}
