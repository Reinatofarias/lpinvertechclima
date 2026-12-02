import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";

// GET /api/sis/painel → números da tela inicial
export async function GET() {
  const negado = await exigirSessao();
  if (negado) return negado;
  try {
    const db = await banco();
    const [fin] = await db<{ entradas: number; saidas: number; a_pagar: number; a_receber: number }[]>`
      with mes as (select date_trunc('month', (now() at time zone 'America/Araguaina'))::date as ini)
      select
        coalesce(sum(valor) filter (where tipo = 'receita'), 0)::float8 as entradas,
        coalesce(sum(valor) filter (where tipo = 'despesa'), 0)::float8 as saidas,
        coalesce(sum(valor) filter (where tipo = 'despesa' and status = 'pendente'), 0)::float8 as a_pagar,
        coalesce(sum(valor) filter (where tipo = 'receita' and status = 'pendente'), 0)::float8 as a_receber
      from fin_lancamentos, mes
      where data >= mes.ini and data < (mes.ini + interval '1 month')`;
    const [cx] = await db<{ total: number }[]>`
      select coalesce(sum(case when m.tipo = 'resgatar' then -m.valor else m.valor end), 0)::float8 as total
      from fin_caixinha_mov m join fin_caixinhas c on c.id = m.caixinha_id where not c.arquivada`;
    const [cli] = await db<{ clientes: number; leads: number; leads_semana: number }[]>`
      select count(*) filter (where status = 'cliente')::int as clientes,
        count(*) filter (where status = 'lead')::int as leads,
        count(*) filter (where status = 'lead' and criado_em > now() - interval '7 days')::int as leads_semana
      from clientes`;
    const leads = await db`
      select id, nome, telefone, origem, criado_em from clientes
      where status = 'lead' order by criado_em desc limit 5`;
    return NextResponse.json({ financeiro: fin, caixinhas: cx.total, clientes: cli, leads });
  } catch (e) {
    return erroBanco(e);
  }
}
