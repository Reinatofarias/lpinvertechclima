import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { validarCaixinha } from "../validar";

type Ctx = { params: Promise<{ id: string }> };
async function idDe(ctx: Ctx) {
  const n = Number((await ctx.params).id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// PUT /api/fin/caixinhas/:id → editar nome, emoji, meta, prazo, dono
export async function PUT(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Caixinha inválida." }, { status: 400 });
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {}
  const r = validarCaixinha(body);
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 });
  const v = r.v;
  try {
    const db = await banco();
    await db`
      update fin_caixinhas set nome = ${v.nome}, emoji = ${v.emoji}, meta = ${v.meta}, prazo = ${v.prazo}::date,
        centro = ${v.centro}, pessoa_id = ${v.pessoa_id}
      where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}

// PATCH /api/fin/caixinhas/:id { arquivada: boolean }
export async function PATCH(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Caixinha inválida." }, { status: 400 });
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {}
  if (typeof body.arquivada !== "boolean") return NextResponse.json({ erro: "Pedido inválido." }, { status: 400 });
  try {
    const db = await banco();
    await db`update fin_caixinhas set arquivada = ${body.arquivada} where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}

// DELETE /api/fin/caixinhas/:id → só se estiver zerada
export async function DELETE(_r: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Caixinha inválida." }, { status: 400 });
  try {
    const db = await banco();
    const [{ saldo }] = await db<{ saldo: number }[]>`
      select coalesce(sum(case when tipo = 'resgatar' then -valor else valor end), 0)::float8 as saldo
      from fin_caixinha_mov where caixinha_id = ${id}`;
    if (Math.abs(saldo) >= 0.01) {
      return NextResponse.json({ erro: "Resgate todo o dinheiro antes de excluir a caixinha." }, { status: 409 });
    }
    await db`delete from fin_caixinhas where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
