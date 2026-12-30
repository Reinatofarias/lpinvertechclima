import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { nomesTecnicos } from "@/lib/sistema/tecnicosServidor";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";

const reData = /^\d{4}-\d{2}-\d{2}$/;

// GET /api/sis/resultados?de=AAAA-MM-DD&ate=AAAA-MM-DD
export async function GET(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const q = new URL(request.url).searchParams;
  const de = reData.test(q.get("de") ?? "") ? q.get("de")! : "1900-01-01";
  const ate = reData.test(q.get("ate") ?? "") ? q.get("ate")! : "2999-12-31";
  try {
    const db = await banco();
    // datas no fuso de Palmas
    // o serviço conta no dia informado ao concluir (o mesmo do Financeiro), não no dia em que foi registrado no sistema
    const dia = db`coalesce((select l.data from fin_lancamentos l where l.id = o.lancamento_id),
      (o.concluido_em at time zone 'America/Araguaina')::date)`;
    const periodo = db`${dia} between ${de}::date and ${ate}::date`;

    const [resumo] = await db`
      select
        count(*) filter (where o.status = 'concluido' and ${periodo})::int as servicos,
        coalesce(sum(o.valor_total) filter (where o.status = 'concluido' and ${periodo}), 0)::float8 as faturado,
        coalesce(sum(o.custo_material) filter (where o.status = 'concluido' and ${periodo}), 0)::float8 as material,
        coalesce(sum(o.comissao_valor) filter (where o.status = 'concluido' and ${periodo}), 0)::float8 as comissao,
        count(*) filter (where (o.criado_em at time zone 'America/Araguaina')::date between ${de}::date and ${ate}::date)::int as orcamentos,
        count(*) filter (where (o.criado_em at time zone 'America/Araguaina')::date between ${de}::date and ${ate}::date
          and o.aprovado_em is not null)::int as aprovados,
        count(*) filter (where o.status = 'concluido' and ${periodo} and o.recibo_assinado_em is not null)::int as assinados,
        coalesce(sum(o.valor_total) filter (where o.status = 'concluido' and not o.pago), 0)::float8 as a_receber
      from ordens o`;

    const porTipo = await db`
      select o.tipo_servico as nome, count(*)::int as qtd, sum(o.valor_total)::float8 as total,
        sum(o.custo_material)::float8 as material, sum(o.comissao_valor)::float8 as comissao
      from ordens o where o.status = 'concluido' and ${periodo}
      group by 1 order by total desc`;

    const porTecnico = await db`
      select t.pessoa_id as id, coalesce(p.nome, 'Sem técnico') as nome, p.comissao_pct::float8 as comissao_pct, count(*)::int as qtd,
        sum(o.valor_total)::float8 as total, coalesce(sum(t.comissao_valor), 0)::float8 as comissao
      from ordens o left join ordem_tecnicos t on t.ordem_id = o.id left join fin_pessoas p on p.id = t.pessoa_id
      where o.status = 'concluido' and ${periodo}
      group by 1, 2, 3 order by t.pessoa_id is null, total desc`;

    const servicos = await db`
      select o.id, o.tipo_servico as tipo, c.nome as cliente, to_char(${dia}, 'YYYY-MM-DD') as data, o.valor_total::float8 as valor,
        o.custo_material::float8 as material, o.comissao_valor::float8 as comissao, ${nomesTecnicos(db)} as tecnicos,
        coalesce((select jsonb_agg(jsonb_build_object('id', t.pessoa_id, 'pct', t.comissao_pct, 'comissao', t.comissao_valor))
          from ordem_tecnicos t where t.ordem_id = o.id), '[]'::jsonb) as comissoes
      from ordens o join clientes c on c.id = o.cliente_id
      where o.status = 'concluido' and ${periodo}
      order by ${dia} desc, o.id desc limit 1000`;

    // Entradas do Financeiro que não vieram de um serviço concluído: é a diferença entre as duas telas
    const outrasEntradas = await db`
      select l.id, l.descricao, to_char(l.data, 'YYYY-MM-DD') as data, l.valor::float8 as valor,
        not exists (select 1 from contrato_cobrancas k where k.lancamento_id = l.id) and l.ordem_id is null as pode_virar_servico
      from fin_lancamentos l
      where l.tipo = 'receita' and l.data between ${de}::date and ${ate}::date
        and not exists (select 1 from ordens o where o.lancamento_id = l.id and o.status = 'concluido')
      order by l.data desc, l.id desc`;

    const [{ entradas }] = await db<{ entradas: number }[]>`
      select coalesce(sum(valor), 0)::float8 as entradas from fin_lancamentos
      where tipo = 'receita' and data between ${de}::date and ${ate}::date`;

    // Leads que chegaram no período: de onde vieram, quantos fecharam e quanto já faturaram
    const porOrigem = await db`
      with leads as (
        select c.id, coalesce(c.origem, 'Não informado') as origem,
          (select ls.utm_campaign from leads_site ls where ls.cliente_id = c.id and ls.utm_campaign is not null
            order by ls.criado_em limit 1) as campanha
        from clientes c
        where (c.criado_em at time zone 'America/Araguaina')::date between ${de}::date and ${ate}::date
      ), vendas as (
        select o.cliente_id, count(*) as qtd, sum(o.valor_total) as total
        from ordens o where o.status = 'concluido' group by 1
      )
      select l.origem, l.campanha, count(*)::int as leads,
        count(v.cliente_id)::int as fecharam,
        coalesce(sum(v.total), 0)::float8 as faturado
      from leads l left join vendas v on v.cliente_id = l.id
      group by l.origem, l.campanha
      order by leads desc`;

    const termos = await db`
      select ls.utm_term as termo, count(distinct ls.cliente_id)::int as leads,
        count(distinct o.cliente_id)::int as fecharam
      from leads_site ls
      left join ordens o on o.cliente_id = ls.cliente_id and o.status = 'concluido'
      where ls.utm_term is not null
        and (ls.criado_em at time zone 'America/Araguaina')::date between ${de}::date and ${ate}::date
      group by 1 order by leads desc limit 15`;

    return NextResponse.json({ resumo, porTipo, porTecnico, servicos, entradas, outrasEntradas, porOrigem, termos });
  } catch (e) {
    return erroBanco(e);
  }
}
