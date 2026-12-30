import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { criarAcerto, lerAcertos } from "@/lib/sistema/acertosServidor";

// GET /api/sis/acertos → conta de cada técnico: comissão de todos os serviços concluídos, vales, pagamentos e quanto falta pagar
export async function GET() {
  const negado = await exigirSessao();
  if (negado) return negado;
  try {
    return NextResponse.json({ acertos: await lerAcertos(await banco()) });
  } catch (e) {
    return erroBanco(e);
  }
}

// POST /api/sis/acertos { pessoa_id, tipo: vale|pagamento, valor, data, descricao, forma_pagamento, lancado_por_id, financeiro }
//   financeiro: false = não cria a saída no Financeiro (já foi pago por fora)
// POST /api/sis/acertos { pessoa_id, lancamento_id } → um gasto que já está no Financeiro passa a contar como vale
export async function POST(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  try {
    const erro = await criarAcerto(await banco(), b);
    return erro ? NextResponse.json({ erro }, { status: 400 }) : NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
