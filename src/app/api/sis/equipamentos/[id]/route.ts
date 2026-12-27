import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { validarEquipamento } from "../../clientes/validar";

type Ctx = { params: Promise<{ id: string }> };
async function idDe(ctx: Ctx) {
  const n = Number((await ctx.params).id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// PUT /api/sis/equipamentos/:id → editar
export async function PUT(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Equipamento inválido." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const v = validarEquipamento(b).v;
  try {
    const db = await banco();
    await db`
      update equipamentos set tipo = ${v.tipo}, marca = ${v.marca}, modelo = ${v.modelo}, btus = ${v.btus},
        local = ${v.local}, numero_serie = ${v.numero_serie}, instalado_em = ${v.instalado_em}::date,
        ultima_manutencao = ${v.ultima_manutencao}::date, intervalo_meses = ${v.intervalo_meses},
        observacao = ${v.observacao}, ativo = ${v.ativo}, automatico = false
      where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}

// DELETE /api/sis/equipamentos/:id → se já apareceu em alguma OS, só desativa
export async function DELETE(_r: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Equipamento inválido." }, { status: 400 });
  try {
    const db = await banco();
    const usado = await db`select 1 from ordens where ${id} = any(equipamento_ids) limit 1`;
    if (usado.length) await db`update equipamentos set ativo = false where id = ${id}`;
    else await db`delete from equipamentos where id = ${id}`;
    return NextResponse.json({ ok: true, desativado: usado.length > 0 });
  } catch (e) {
    return erroBanco(e);
  }
}
