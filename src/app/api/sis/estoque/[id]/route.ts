import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { validarItem } from "../validar";

type Ctx = { params: Promise<{ id: string }> };
async function idDe(ctx: Ctx) {
  const n = Number((await ctx.params).id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// GET /api/sis/estoque/:id → movimentos
export async function GET(_r: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Item inválido." }, { status: 400 });
  try {
    const db = await banco();
    const movimentos = await db`
      select m.id, m.tipo, m.quantidade::float8 as quantidade, m.custo_unit::float8 as custo_unit, m.ordem_id,
        to_char(m.data, 'YYYY-MM-DD') as data, p.nome as lancado_por_nome, m.observacao
      from estoque_mov m left join fin_pessoas p on p.id = m.lancado_por_id
      where m.item_id = ${id} order by m.data desc, m.id desc limit 200`;
    return NextResponse.json({ movimentos });
  } catch (e) {
    return erroBanco(e);
  }
}

// PUT /api/sis/estoque/:id → editar dados (não a quantidade)
export async function PUT(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Item inválido." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const r = validarItem(b);
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 });
  const v = r.v;
  try {
    const db = await banco();
    await db`update estoque_itens set nome = ${v.nome}, unidade = ${v.unidade}, minimo = ${v.minimo},
      custo_unit = ${v.custo_unit}, preco_venda = ${v.preco_venda}, ativo = ${b.ativo !== false} where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}

// DELETE /api/sis/estoque/:id → exclui a peça e o histórico dela (despesas de compra continuam no Financeiro)
export async function DELETE(_r: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Item inválido." }, { status: 400 });
  try {
    const db = await banco();
    await db`delete from estoque_itens where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
