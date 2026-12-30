import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";

type Ctx = { params: Promise<{ id: string }> };

// DELETE /api/sis/acertos/:id → tira o vale ou o pagamento da conta do técnico.
// A saída que o próprio acerto criou no Financeiro sai junto; um gasto que já existia lá continua.
export async function DELETE(_request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erro: "Registro inválido." }, { status: 400 });
  try {
    const db = await banco();
    await db.begin(async (tx) => {
      const [a] = await tx<{ lancamento_id: number | null; criou_lancamento: boolean }[]>`
        delete from tecnico_acertos where id = ${id} returning lancamento_id, criou_lancamento`;
      if (a?.lancamento_id && a.criou_lancamento) await tx`delete from fin_lancamentos where id = ${a.lancamento_id}`;
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
