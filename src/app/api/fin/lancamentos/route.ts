import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { validarEntrada } from "@/lib/sistema/tipos";
import { lerParcelamento, preverParcelas } from "@/lib/sistema/parcelamento";
import { FROM_LANCAMENTO, SELECT_LANCAMENTO } from "./consulta";

const reUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const reData = /^\d{4}-\d{2}-\d{2}$/;

// GET /api/fin/lancamentos?de=AAAA-MM-DD&ate=AAAA-MM-DD&centro=&pessoa=&tipo=&status=&categoria=&lancadoPor=&busca=&parcelamento=
export async function GET(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  try {
    const db = await banco();
    const q = new URL(request.url).searchParams;
    const de = q.get("de");
    const ate = q.get("ate");
    const centro = q.get("centro");
    const pessoa = Number(q.get("pessoa")) || null;
    const tipo = q.get("tipo");
    const status = q.get("status");
    const categoria = Number(q.get("categoria")) || null;
    const lancadoPor = Number(q.get("lancadoPor")) || null;
    const busca = (q.get("busca") ?? "").trim();
    const parcelamento = q.get("parcelamento");

    const rows = await db`
      select ${db.unsafe(SELECT_LANCAMENTO)}
      ${db.unsafe(FROM_LANCAMENTO)}
      where true
      ${de && reData.test(de) ? db`and l.data >= ${de}::date` : db``}
      ${ate && reData.test(ate) ? db`and l.data <= ${ate}::date` : db``}
      ${centro === "empresa" || centro === "pessoal" ? db`and l.centro = ${centro}` : db``}
      ${pessoa ? db`and l.pessoa_id = ${pessoa}` : db``}
      ${tipo === "receita" || tipo === "despesa" ? db`and l.tipo = ${tipo}` : db``}
      ${status === "pago" || status === "pendente" ? db`and l.status = ${status}` : db``}
      ${categoria ? db`and l.categoria_id = ${categoria}` : db``}
      ${lancadoPor ? db`and l.lancado_por_id = ${lancadoPor}` : db``}
      ${busca ? db`and (l.descricao ilike ${"%" + busca + "%"} or l.observacao ilike ${"%" + busca + "%"})` : db``}
      ${parcelamento && reUuid.test(parcelamento) ? db`and l.parcelamento_id = ${parcelamento}::uuid` : db``}
      order by l.data desc, l.id desc
      limit 5000
    `;
    return NextResponse.json({ lancamentos: rows });
  } catch (e) {
    return erroBanco(e);
  }
}

// POST /api/fin/lancamentos  → novo lançamento
export async function POST(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {}
  const r = validarEntrada(body);
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 });

  const pr = lerParcelamento(body, r.v);
  if (!pr.ok) return NextResponse.json({ erro: pr.erro }, { status: 400 });

  // Lançamento repetido (conta fixa mensal): cria N lançamentos, um por mês, com o valor cheio.
  const repetir = pr.p ? 1 : Math.min(Math.max(Number(body.repetir) || 1, 1), 60);
  try {
    const db = await banco();
    const v = r.v;
    const ids: number[] = [];
    await db.begin(async (tx) => {
      if (pr.p) {
        // Compra parcelada no cartão: valor dividido, uma parcela em cada fatura, todas no mesmo grupo.
        const grupo = crypto.randomUUID();
        const parcelas = preverParcelas(v.valor, pr.p.parcelas, v.data, pr.p.fechamento, pr.p.vencimento);
        for (const p of parcelas) {
          const [row] = await tx<{ id: number }[]>`
            insert into fin_lancamentos
              (tipo, descricao, valor, data, vencimento, status, centro, pessoa_id, categoria_id,
               forma_pagamento, lancado_por_id, observacao,
               parcelamento_id, parcela_num, parcela_total, compra_valor, compra_data)
            values
              (${v.tipo}, ${`${v.descricao} (${p.num}/${p.total})`}, ${p.valor}, ${p.vencimento}::date, ${p.vencimento}::date,
               'pendente', ${v.centro}, ${v.pessoa_id}, ${v.categoria_id},
               ${v.forma_pagamento}, ${v.lancado_por_id}, ${v.observacao},
               ${grupo}::uuid, ${p.num}, ${p.total}, ${v.valor}, ${v.data}::date)
            returning id`;
          ids.push(row.id);
        }
        return;
      }
      for (let i = 0; i < repetir; i++) {
        const sufixo = repetir > 1 ? ` (${i + 1}/${repetir})` : "";
        const [row] = await tx<{ id: number }[]>`
          insert into fin_lancamentos
            (tipo, descricao, valor, data, vencimento, status, centro, pessoa_id, categoria_id,
             forma_pagamento, lancado_por_id, observacao)
          values
            (${v.tipo}, ${v.descricao + sufixo}, ${v.valor}, (${v.data}::date + make_interval(months => ${i})),
             ${v.vencimento ? tx`(${v.vencimento}::date + make_interval(months => ${i}))` : null},
             ${i === 0 ? v.status : "pendente"}, ${v.centro}, ${v.pessoa_id}, ${v.categoria_id},
             ${v.forma_pagamento}, ${v.lancado_por_id}, ${v.observacao})
          returning id`;
        ids.push(row.id);
      }
    });
    return NextResponse.json({ ok: true, ids });
  } catch (e) {
    return erroBanco(e);
  }
}
