import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { lancarMensalidades } from "@/lib/sistema/contratosServidor";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";

// POST /api/sis/contratos/cobrancas { mes: "AAAA-MM", lancado_por_id }
// Cria no Financeiro a mensalidade "a receber" de cada contrato ativo naquele mês (sem repetir).
export async function POST(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const mes = typeof b.mes === "string" && /^\d{4}-\d{2}$/.test(b.mes) ? b.mes : null;
  const quem = Number(b.lancado_por_id) || null;
  if (!mes) return NextResponse.json({ erro: "Mês inválido." }, { status: 400 });
  if (!quem) return NextResponse.json({ erro: "Toque em quem está lançando." }, { status: 400 });
  try {
    const db = await banco();
    const criadas = await db.begin((tx) => lancarMensalidades(tx, mes, quem));
    return NextResponse.json({ ok: true, criadas });
  } catch (e) {
    return erroBanco(e);
  }
}
