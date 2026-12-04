import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { avancarAte } from "@/lib/sistema/crmServidor";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { validarContrato } from "./validar";

// GET /api/sis/contratos?mes=AAAA-MM → contratos com a cobrança daquele mês
export async function GET(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const mesQ = new URL(request.url).searchParams.get("mes");
  const mes = mesQ && /^\d{4}-\d{2}$/.test(mesQ) ? mesQ : new Date().toISOString().slice(0, 7);
  try {
    const db = await banco();
    const contratos = await db`
      select k.id, k.cliente_id, c.nome as cliente_nome, c.telefone as cliente_telefone, k.nome,
        k.valor_mensal::float8 as valor_mensal, k.dia_vencimento, to_char(k.inicio, 'YYYY-MM-DD') as inicio,
        to_char(k.fim, 'YYYY-MM-DD') as fim, k.periodicidade_meses, to_char(k.proxima_visita, 'YYYY-MM-DD') as proxima_visita,
        k.responsavel_tecnico, k.observacao, k.ativo,
        (select count(*)::int from equipamentos e where e.cliente_id = k.cliente_id and e.ativo) as qtd_equipamentos,
        cb.lancamento_id as cobranca_id, l.status as cobranca_status,
        (select max(o.concluido_em) from ordens o where o.contrato_id = k.id and o.status = 'concluido') as ultima_visita
      from contratos k
      join clientes c on c.id = k.cliente_id
      left join contrato_cobrancas cb on cb.contrato_id = k.id and cb.mes = ${mes}
      left join fin_lancamentos l on l.id = cb.lancamento_id
      order by k.ativo desc, c.nome`;
    return NextResponse.json({ contratos, mes });
  } catch (e) {
    return erroBanco(e);
  }
}

// POST /api/sis/contratos → novo contrato
export async function POST(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const r = validarContrato(b);
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 });
  const v = r.v;
  try {
    const db = await banco();
    const [row] = await db<{ id: number }[]>`
      insert into contratos (cliente_id, nome, valor_mensal, dia_vencimento, inicio, fim, periodicidade_meses,
        proxima_visita, responsavel_tecnico, observacao)
      values (${v.cliente_id}, ${v.nome}, ${v.valor_mensal}, ${v.dia_vencimento}, ${v.inicio}::date, ${v.fim}::date,
        ${v.periodicidade_meses}, ${v.proxima_visita}::date, ${v.responsavel_tecnico}, ${v.observacao})
      returning id`;
    await db`update clientes set status = 'cliente' where id = ${v.cliente_id} and status = 'lead'`;
    await avancarAte(db, v.cliente_id, "ganho", "Contrato PMOC fechado");
    return NextResponse.json({ ok: true, id: row.id });
  } catch (e) {
    return erroBanco(e);
  }
}
