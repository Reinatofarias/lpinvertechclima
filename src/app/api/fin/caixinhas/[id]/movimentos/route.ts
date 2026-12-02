import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { validarMov } from "../../validar";

type Ctx = { params: Promise<{ id: string }> };
async function idDe(ctx: Ctx) {
  const n = Number((await ctx.params).id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// GET /api/fin/caixinhas/:id/movimentos → histórico
export async function GET(_r: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Caixinha inválida." }, { status: 400 });
  try {
    const db = await banco();
    const movimentos = await db`
      select m.id, m.caixinha_id, m.tipo, m.valor::float8 as valor, to_char(m.data, 'YYYY-MM-DD') as data,
        m.lancado_por_id, p.nome as lancado_por_nome, m.observacao
      from fin_caixinha_mov m left join fin_pessoas p on p.id = m.lancado_por_id
      where m.caixinha_id = ${id}
      order by m.data desc, m.id desc
      limit 500`;
    return NextResponse.json({ movimentos });
  } catch (e) {
    return erroBanco(e);
  }
}

// POST /api/fin/caixinhas/:id/movimentos → guardar / resgatar / rendimento
export async function POST(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Caixinha inválida." }, { status: 400 });
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {}
  const r = validarMov(body);
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 });
  const v = r.v;
  try {
    const db = await banco();
    const erro = await db.begin(async (tx) => {
      // trava a caixinha para não resgatar mais do que tem em lançamentos simultâneos
      const cx = await tx`select id from fin_caixinhas where id = ${id} for update`;
      if (!cx.length) return "Caixinha não encontrada.";
      if (v.tipo === "resgatar") {
        const [{ saldo }] = await tx<{ saldo: number }[]>`
          select coalesce(sum(case when tipo = 'resgatar' then -valor else valor end), 0)::float8 as saldo
          from fin_caixinha_mov where caixinha_id = ${id}`;
        if (v.valor > saldo + 0.001) {
          return `A caixinha só tem ${saldo.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}.`;
        }
      }
      await tx`
        insert into fin_caixinha_mov (caixinha_id, tipo, valor, data, lancado_por_id, observacao)
        values (${id}, ${v.tipo}, ${v.valor}, ${v.data}::date, ${v.lancado_por_id}, ${v.observacao})`;
      return null;
    });
    if (erro) return NextResponse.json({ erro }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
