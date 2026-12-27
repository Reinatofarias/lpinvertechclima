import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessaoCom } from "@/lib/sistema/api";
import { enviarAviso, pushConfigurado } from "@/lib/sistema/push";
import { montarResumo } from "@/lib/sistema/resumo";

// POST /api/sis/push/teste { endpoint, resumo?: boolean } → manda uma notificação só para este celular
export async function POST(request: Request) {
  const r = await exigirSessaoCom();
  if ("negado" in r) return r.negado;
  if (!pushConfigurado()) return NextResponse.json({ erro: "Notificações ainda não configuradas no servidor." }, { status: 503 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  if (typeof b.endpoint !== "string") return NextResponse.json({ erro: "Pedido inválido." }, { status: 400 });
  try {
    const db = await banco();
    const aviso =
      b.resumo === true
        ? ((await montarResumo(db, { financeiro: r.sessao.papel === "admin", tecnicoId: r.sessao.papel === "tecnico" ? r.sessao.pessoaId : null })) ?? { titulo: "Bom dia! ☀️", corpo: "Nada pendente para hoje.", url: "/sistema" })
        : { titulo: "Notificações ativadas ✅", corpo: "Você vai receber o resumo do dia e os avisos de leads, orçamentos e recibos.", url: "/sistema" };
    const n = await enviarAviso(db, aviso, { endpoint: b.endpoint });
    if (!n) return NextResponse.json({ erro: "Não foi possível enviar para este celular. Ative de novo." }, { status: 410 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
