import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { refazerComissoes } from "@/lib/sistema/tecnicosServidor";

// PATCH /api/sis/equipe { id, tecnico?, comissao_pct?, refazer?, telefone? }
// refazer: aplica o novo % também aos serviços já concluídos dessa pessoa
// (nome e ativo continuam em /api/fin/cadastros)
export async function PATCH(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const id = Number(b.id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erro: "Pessoa inválida." }, { status: 400 });
  try {
    const db = await banco();
    if (typeof b.tecnico === "boolean") await db`update fin_pessoas set tecnico = ${b.tecnico} where id = ${id}`;
    if (b.comissao_pct !== undefined) {
      const pct = Math.min(Math.max(Number(String(b.comissao_pct).replace(",", ".")) || 0, 0), 100);
      await db.begin(async (tx) => {
        await tx`update fin_pessoas set comissao_pct = ${pct} where id = ${id}`;
        if (b.refazer === true) await refazerComissoes(tx, id);
      });
    }
    if (typeof b.telefone === "string") await db`update fin_pessoas set telefone = ${b.telefone.slice(0, 30) || null} where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
