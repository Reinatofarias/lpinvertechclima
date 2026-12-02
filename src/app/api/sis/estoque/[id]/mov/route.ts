import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/sis/estoque/:id/mov
// { tipo: "entrada", quantidade, custo_unit, lancar_financeiro?, forma_pagamento?, data, lancado_por_id }
// { tipo: "saida", quantidade, data, lancado_por_id, observacao }
// { tipo: "ajuste", contagem, lancado_por_id }  → acerta para a quantidade contada
export async function POST(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erro: "Item inválido." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const num = (x: unknown) => {
    const n = typeof x === "number" ? x : Number(String(x ?? "").replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) ? n : NaN;
  };
  const data = typeof b.data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.data) ? b.data : null;
  const quem = Number(b.lancado_por_id) || null;
  const obs = typeof b.observacao === "string" ? b.observacao.slice(0, 200) || null : null;
  if (!quem) return NextResponse.json({ erro: "Toque em quem está lançando." }, { status: 400 });

  try {
    const db = await banco();
    const erro = await db.begin(async (tx) => {
      const [item] = await tx<{ nome: string; quantidade: number; unidade: string }[]>`
        select nome, quantidade::float8 as quantidade, unidade from estoque_itens where id = ${id} for update`;
      if (!item) return "Item não encontrado.";

      if (b.tipo === "entrada") {
        const q = num(b.quantidade);
        const custo = Math.max(0, num(b.custo_unit) || 0);
        if (!(q > 0)) return "Informe a quantidade.";
        let lancId: number | null = null;
        if (b.lancar_financeiro === true && custo > 0) {
          const [cat] = await tx<{ id: number }[]>`
            select id from fin_categorias where tipo = 'despesa' and nome ilike 'Material%' order by id limit 1`;
          const [l] = await tx<{ id: number }[]>`
            insert into fin_lancamentos (tipo, descricao, valor, data, status, centro, categoria_id, forma_pagamento, lancado_por_id, observacao)
            values ('despesa', ${`Compra: ${String(q).replace(".", ",")} ${item.unidade} de ${item.nome}`.slice(0, 200)},
              ${Math.round(q * custo * 100) / 100}, ${data ?? new Date().toISOString().slice(0, 10)}::date, 'pago', 'empresa',
              ${cat?.id ?? null}, ${typeof b.forma_pagamento === "string" ? b.forma_pagamento : null}, ${quem}, 'Lançado pelo estoque')
            returning id`;
          lancId = l.id;
        }
        await tx`update estoque_itens set quantidade = quantidade + ${q}, custo_unit = case when ${custo} > 0 then ${custo} else custo_unit end where id = ${id}`;
        await tx`insert into estoque_mov (item_id, tipo, quantidade, custo_unit, lancamento_id, data, lancado_por_id, observacao)
          values (${id}, 'entrada', ${q}, ${custo || null}, ${lancId}, coalesce(${data}::date, current_date), ${quem}, ${obs})`;
        return null;
      }
      if (b.tipo === "saida") {
        const q = num(b.quantidade);
        if (!(q > 0)) return "Informe a quantidade.";
        await tx`update estoque_itens set quantidade = quantidade - ${q} where id = ${id}`;
        await tx`insert into estoque_mov (item_id, tipo, quantidade, data, lancado_por_id, observacao)
          values (${id}, 'saida', ${q}, coalesce(${data}::date, current_date), ${quem}, ${obs})`;
        return null;
      }
      if (b.tipo === "ajuste") {
        const contagem = num(b.contagem);
        if (!(contagem >= 0)) return "Informe a quantidade contada.";
        const dif = Math.round((contagem - item.quantidade) * 1000) / 1000;
        if (dif === 0) return null;
        await tx`update estoque_itens set quantidade = ${contagem} where id = ${id}`;
        await tx`insert into estoque_mov (item_id, tipo, quantidade, data, lancado_por_id, observacao)
          values (${id}, 'ajuste', ${dif}, current_date, ${quem}, ${obs ?? "Contagem"})`;
        return null;
      }
      return "Movimento inválido.";
    });
    if (erro) return NextResponse.json({ erro }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
