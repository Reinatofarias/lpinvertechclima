import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { gravarItensKit, validarKit } from "../validar";

type Ctx = { params: Promise<{ id: string }> };
async function idDe(ctx: Ctx) {
  const n = Number((await ctx.params).id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// PUT /api/sis/kits/:id → troca nome, tipo, padrão e itens
export async function PUT(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Kit inválido." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const r = validarKit(b);
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 });
  try {
    const db = await banco();
    const achou = await db.begin(async (tx) => {
      const upd = await tx`update estoque_kits set nome = ${r.v.nome}, tipo_servico = ${r.v.tipo_servico}, padrao = ${r.v.padrao}
        where id = ${id} returning id`;
      if (!upd.length) return false;
      await gravarItensKit(tx, id, r.v);
      return true;
    });
    if (!achou) return NextResponse.json({ erro: "Kit não encontrado." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}

// DELETE /api/sis/kits/:id (os orçamentos que usaram o kit não mudam)
export async function DELETE(_r: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Kit inválido." }, { status: 400 });
  try {
    const db = await banco();
    await db`delete from estoque_kits where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
