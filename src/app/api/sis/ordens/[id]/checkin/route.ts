import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessaoCom } from "@/lib/sistema/api";

type Ctx = { params: Promise<{ id: string }> };
const TIPOS = ["a_caminho", "chegou", "saiu"];

// GET /api/sis/ordens/:id/checkin → registros de "a caminho" e "chegou"
export async function GET(_r: Request, ctx: Ctx) {
  const r = await exigirSessaoCom();
  if ("negado" in r) return r.negado;
  const id = Number((await ctx.params).id);
  try {
    const db = await banco();
    const registros = await db`
      select id, tipo, lat, lng, precisao, usuario, criado_em from ordem_checkins where ordem_id = ${id} order by criado_em`;
    return NextResponse.json({ registros });
  } catch (e) {
    return erroBanco(e);
  }
}

// POST /api/sis/ordens/:id/checkin { tipo, lat?, lng?, precisao? }
export async function POST(request: Request, ctx: Ctx) {
  const r = await exigirSessaoCom();
  if ("negado" in r) return r.negado;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erro: "Serviço inválido." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  if (typeof b.tipo !== "string" || !TIPOS.includes(b.tipo)) return NextResponse.json({ erro: "Registro inválido." }, { status: 400 });
  const num = (v: unknown, min: number, max: number) => (typeof v === "number" && isFinite(v) && v >= min && v <= max ? v : null);
  const lat = num(b.lat, -90, 90);
  const lng = num(b.lng, -180, 180);
  const precisao = num(b.precisao, 0, 100000);
  try {
    const db = await banco();
    const [o] = await db<{ status: string }[]>`select status from ordens where id = ${id}`;
    if (!o) return NextResponse.json({ erro: "Serviço não encontrado." }, { status: 404 });
    if (["concluido", "cancelado"].includes(o.status)) return NextResponse.json({ erro: "Esse serviço já foi encerrado." }, { status: 409 });
    const [reg] = await db`
      insert into ordem_checkins (ordem_id, tipo, lat, lng, precisao, usuario, pessoa_id)
      values (${id}, ${b.tipo}, ${lat}, ${lng}, ${precisao}, ${r.sessao.nome}, ${r.sessao.pessoaId})
      returning id, tipo, lat, lng, precisao, usuario, criado_em`;
    // chegou no cliente: o serviço passa a "em andamento"
    if (b.tipo === "chegou") {
      await db`update ordens set status = 'em_andamento', aprovado_em = coalesce(aprovado_em, now()), atualizado_em = now()
        where id = ${id} and status in ('aprovado','agendado')`;
    }
    return NextResponse.json({ ok: true, registro: reg });
  } catch (e) {
    return erroBanco(e);
  }
}
