import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import type { Kit } from "@/lib/sistema/materiais";
import { gravarItensKit, validarKit } from "./validar";

// GET /api/sis/kits → kits com os itens
export async function GET() {
  const negado = await exigirSessao();
  if (negado) return negado;
  try {
    const db = await banco();
    const kits = await db<Kit[]>`
      select k.id, k.nome, k.tipo_servico, k.padrao,
        coalesce((select json_agg(json_build_object('item_id', ki.item_id, 'qtd', ki.qtd::float8, 'por_aparelho', ki.por_aparelho)
          order by i.nome) from estoque_kit_itens ki join estoque_itens i on i.id = ki.item_id where ki.kit_id = k.id), '[]') as itens
      from estoque_kits k order by k.tipo_servico nulls last, k.nome`;
    return NextResponse.json({ kits });
  } catch (e) {
    return erroBanco(e);
  }
}

// POST /api/sis/kits { nome, tipo_servico?, padrao?, itens: [{ item_id, qtd, por_aparelho }] }
export async function POST(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const r = validarKit(b);
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 });
  try {
    const db = await banco();
    const id = await db.begin(async (tx) => {
      const [k] = await tx<{ id: number }[]>`
        insert into estoque_kits (nome, tipo_servico, padrao) values (${r.v.nome}, ${r.v.tipo_servico}, ${r.v.padrao}) returning id`;
      await gravarItensKit(tx, k.id, r.v);
      return k.id;
    });
    return NextResponse.json({ ok: true, id });
  } catch (e) {
    return erroBanco(e);
  }
}
