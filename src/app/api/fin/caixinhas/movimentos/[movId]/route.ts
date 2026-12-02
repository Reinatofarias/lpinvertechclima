import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";

type Ctx = { params: Promise<{ movId: string }> };

// DELETE /api/fin/caixinhas/movimentos/:movId → desfazer um movimento
export async function DELETE(_r: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = Number((await ctx.params).movId);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erro: "Movimento inválido." }, { status: 400 });
  try {
    const db = await banco();
    const erro = await db.begin(async (tx) => {
      const [m] = await tx<{ caixinha_id: number; tipo: string; valor: number }[]>`
        select caixinha_id, tipo, valor::float8 as valor from fin_caixinha_mov where id = ${id}`;
      if (!m) return null;
      await tx`select id from fin_caixinhas where id = ${m.caixinha_id} for update`;
      // apagar um "guardar" ou "rendeu" não pode deixar a caixinha negativa
      if (m.tipo !== "resgatar") {
        const [{ saldo }] = await tx<{ saldo: number }[]>`
          select coalesce(sum(case when tipo = 'resgatar' then -valor else valor end), 0)::float8 as saldo
          from fin_caixinha_mov where caixinha_id = ${m.caixinha_id}`;
        if (saldo - m.valor < -0.001) return "Esse dinheiro já foi resgatado. Apague o resgate antes.";
      }
      await tx`delete from fin_caixinha_mov where id = ${id}`;
      return null;
    });
    if (erro) return NextResponse.json({ erro }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
