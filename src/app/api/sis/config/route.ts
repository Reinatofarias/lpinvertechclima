import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";

// Configurações simples (textos das mensagens, links). Só chaves conhecidas.
const CHAVES = ["msg_lembrete", "link_avaliacao_google", "chave_pix", "pix_tipo", "pix_nome", "estoque_baixa_em"];

// GET /api/sis/config → { valores: { chave: valor } }
export async function GET() {
  const negado = await exigirSessao();
  if (negado) return negado;
  try {
    const db = await banco();
    const rows = await db<{ chave: string; valor: string }[]>`select chave, valor from sis_config where chave = any(${CHAVES})`;
    return NextResponse.json({ valores: Object.fromEntries(rows.map((r) => [r.chave, r.valor])) });
  } catch (e) {
    return erroBanco(e);
  }
}

// PUT /api/sis/config { chave, valor }
export async function PUT(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const chave = typeof b.chave === "string" ? b.chave : "";
  if (!CHAVES.includes(chave)) return NextResponse.json({ erro: "Configuração inválida." }, { status: 400 });
  const valor = typeof b.valor === "string" ? b.valor.slice(0, 2000) : "";
  if (chave === "estoque_baixa_em" && !["aprovacao", "conclusao"].includes(valor)) {
    return NextResponse.json({ erro: "Escolha quando o estoque sai." }, { status: 400 });
  }
  try {
    const db = await banco();
    if (!valor.trim()) await db`delete from sis_config where chave = ${chave}`;
    else await db`insert into sis_config (chave, valor) values (${chave}, ${valor})
      on conflict (chave) do update set valor = excluded.valor`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
