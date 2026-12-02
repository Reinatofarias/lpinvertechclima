import { NextResponse } from "next/server";
import { excluirContratos } from "@/lib/sistema/exclusoes";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { validarContrato } from "../validar";

type Ctx = { params: Promise<{ id: string }> };

// PUT /api/sis/contratos/:id → editar (inclui ativo)
export async function PUT(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erro: "Contrato inválido." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const r = validarContrato(b);
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 });
  const v = r.v;
  try {
    const db = await banco();
    await db`
      update contratos set cliente_id = ${v.cliente_id}, nome = ${v.nome}, valor_mensal = ${v.valor_mensal},
        dia_vencimento = ${v.dia_vencimento}, inicio = ${v.inicio}::date, fim = ${v.fim}::date,
        periodicidade_meses = ${v.periodicidade_meses}, proxima_visita = ${v.proxima_visita}::date,
        responsavel_tecnico = ${v.responsavel_tecnico}, observacao = ${v.observacao}, ativo = ${v.ativo}
      where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}

// DELETE /api/sis/contratos/:id → exclui o contrato e as cobranças pendentes dele
export async function DELETE(_r: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erro: "Contrato inválido." }, { status: 400 });
  try {
    const db = await banco();
    await db.begin((tx) => excluirContratos(tx, [id]));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
