import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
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
    const criadas = await db.begin(async (tx) => {
      const [cat] = await tx<{ id: number }[]>`
        select id from fin_categorias where tipo = 'receita' and nome ilike 'Contratos%' order by id limit 1`;
      const pendentes = await tx<{ id: number; nome: string; cliente_id: number; cliente_nome: string; valor: number; dia: number }[]>`
        select k.id, k.nome, k.cliente_id, c.nome as cliente_nome, k.valor_mensal::float8 as valor, k.dia_vencimento as dia
        from contratos k join clientes c on c.id = k.cliente_id
        where k.ativo and k.valor_mensal > 0
          and to_char(k.inicio, 'YYYY-MM') <= ${mes}
          and (k.fim is null or to_char(k.fim, 'YYYY-MM') >= ${mes})
          and not exists (select 1 from contrato_cobrancas cb where cb.contrato_id = k.id and cb.mes = ${mes})
        for update of k`;
      for (const k of pendentes) {
        const venc = `${mes}-${String(k.dia).padStart(2, "0")}`;
        const [l] = await tx<{ id: number }[]>`
          insert into fin_lancamentos (tipo, descricao, valor, data, vencimento, status, centro, categoria_id,
            lancado_por_id, observacao, cliente_id)
          values ('receita', ${`Mensalidade ${mes.split("-").reverse().join("/")} · ${k.nome} · ${k.cliente_nome}`.slice(0, 200)},
            ${k.valor}, ${venc}::date, ${venc}::date, 'pendente', 'empresa', ${cat?.id ?? null}, ${quem},
            'Gerado pelo contrato', ${k.cliente_id})
          returning id`;
        await tx`insert into contrato_cobrancas (contrato_id, mes, lancamento_id) values (${k.id}, ${mes}, ${l.id})`;
      }
      return pendentes.length;
    });
    return NextResponse.json({ ok: true, criadas });
  } catch (e) {
    return erroBanco(e);
  }
}
