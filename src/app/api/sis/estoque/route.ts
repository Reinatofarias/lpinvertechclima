import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { validarItem } from "./validar";

// GET /api/sis/estoque → itens
export async function GET() {
  const negado = await exigirSessao();
  if (negado) return negado;
  try {
    const db = await banco();
    const itens = await db`
      select id, nome, unidade, quantidade::float8 as quantidade, minimo::float8 as minimo,
        custo_unit::float8 as custo_unit, preco_venda::float8 as preco_venda, ativo
      from estoque_itens order by ativo desc, nome`;
    return NextResponse.json({ itens });
  } catch (e) {
    return erroBanco(e);
  }
}

// POST /api/sis/estoque → novo item (com quantidade inicial opcional)
export async function POST(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const r = validarItem(b);
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 });
  const v = r.v;
  const inicial = Math.max(0, Number(b.quantidade) || 0);
  try {
    const db = await banco();
    const id = await db.begin(async (tx) => {
      const [row] = await tx<{ id: number }[]>`
        insert into estoque_itens (nome, unidade, quantidade, minimo, custo_unit, preco_venda)
        values (${v.nome}, ${v.unidade}, ${inicial}, ${v.minimo}, ${v.custo_unit}, ${v.preco_venda}) returning id`;
      if (inicial > 0) {
        await tx`insert into estoque_mov (item_id, tipo, quantidade, custo_unit, lancado_por_id, observacao)
          values (${row.id}, 'ajuste', ${inicial}, ${v.custo_unit}, ${Number(b.lancado_por_id) || null}, 'Quantidade inicial')`;
      }
      return row.id;
    });
    return NextResponse.json({ ok: true, id });
  } catch (e) {
    return erroBanco(e);
  }
}
