import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { validarEntrada } from "@/lib/sistema/tipos";

type Ctx = { params: Promise<{ id: string }> };

async function idDe(ctx: Ctx) {
  const { id } = await ctx.params;
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// PUT /api/fin/lancamentos/:id  → editar
export async function PUT(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Lançamento inválido." }, { status: 400 });
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {}
  const r = validarEntrada(body);
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 });
  const v = r.v;
  try {
    const db = await banco();
    const res = await db`
      update fin_lancamentos set
        tipo = ${v.tipo}, descricao = ${v.descricao}, valor = ${v.valor}, data = ${v.data}::date,
        vencimento = ${v.vencimento}::date, status = ${v.status}, centro = ${v.centro},
        pessoa_id = ${v.pessoa_id}, categoria_id = ${v.categoria_id}, forma_pagamento = ${v.forma_pagamento},
        lancado_por_id = ${v.lancado_por_id}, observacao = ${v.observacao}, atualizado_em = now()
      where id = ${id}`;
    if (res.count === 0) return NextResponse.json({ erro: "Lançamento não encontrado." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}

// PATCH /api/fin/lancamentos/:id  → só o status (marcar como pago/pendente)
export async function PATCH(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Lançamento inválido." }, { status: 400 });
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {}
  const status = body.status === "pago" ? "pago" : body.status === "pendente" ? "pendente" : null;
  if (!status) return NextResponse.json({ erro: "Status inválido." }, { status: 400 });
  try {
    const db = await banco();
    await db`update fin_lancamentos set status = ${status}, atualizado_em = now() where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}

// DELETE /api/fin/lancamentos/:id            → só este lançamento
// DELETE /api/fin/lancamentos/:id?todas=1    → todas as parcelas da mesma compra parcelada
export async function DELETE(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Lançamento inválido." }, { status: 400 });
  const todas = new URL(request.url).searchParams.get("todas") === "1";
  try {
    const db = await banco();
    if (todas) {
      const res = await db`
        delete from fin_lancamentos
        where id = ${id}
           or parcelamento_id = (select parcelamento_id from fin_lancamentos where id = ${id} and parcelamento_id is not null)`;
      return NextResponse.json({ ok: true, excluidos: res.count });
    }
    await db`delete from fin_lancamentos where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
