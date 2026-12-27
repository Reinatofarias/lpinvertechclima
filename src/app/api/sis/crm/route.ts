import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";

// GET /api/sis/crm?dias=30 → quadro do funil + números do período
export async function GET(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const dias = Math.min(365, Math.max(1, Number(new URL(request.url).searchParams.get("dias")) || 30));
  try {
    const db = await banco();
    // Em aberto: todos. Fechados e desqualificados: só os do período (para o quadro não crescer sem fim).
    const leads = await db`
      select c.id, c.nome, c.telefone, c.bairro, c.origem, c.etapa, c.etapa_em, c.motivo_perda, c.responsavel_id,
        p.nome as responsavel, to_char(c.proximo_contato, 'YYYY-MM-DD') as proximo_contato, c.primeiro_contato_em, c.ultimo_contato_em, coalesce(c.ciclo_em, c.criado_em) as criado_em, c.ciclo_em is not null as voltou,
        c.origem_detalhe->>'utm_campaign' as campanha, c.origem_detalhe->>'pagina' as pagina,
        (select count(*)::int from crm_atividades a where a.cliente_id = c.id and a.tipo in ('whatsapp','ligacao','visita')) as contatos,
        (select o.valor_total::float8 from ordens o where o.cliente_id = c.id and o.status <> 'cancelado' order by o.criado_em desc limit 1) as valor
      from clientes c left join fin_pessoas p on p.id = c.responsavel_id
      where c.etapa is not null
        and (c.etapa not in ('ganho','desqualificado') or c.etapa_em > now() - make_interval(days => ${dias}))
      order by c.etapa_em desc nulls last
      limit 600`;

    // Números dos leads que ENTRARAM no período
    const [n] = await db`
      with p as (select etapa, primeiro_contato_em, coalesce(ciclo_em, criado_em) as criado_em from clientes where etapa is not null and coalesce(ciclo_em, criado_em) > now() - make_interval(days => ${dias}))
      select
        count(*)::int as entraram,
        count(*) filter (where etapa = 'novo')::int as sem_contato,
        count(*) filter (where etapa = 'novo' and criado_em < now() - interval '24 hours')::int as sem_contato_24h,
        count(*) filter (where etapa in ('qualificado','orcamento','ganho'))::int as qualificados,
        count(*) filter (where etapa = 'desqualificado')::int as desqualificados,
        count(*) filter (where etapa = 'ganho')::int as fechados,
        percentile_cont(0.5) within group (order by extract(epoch from (primeiro_contato_em - criado_em)) / 3600)
          filter (where primeiro_contato_em is not null) as horas_primeiro_contato
      from p`;
    const motivos = await db`
      select coalesce(motivo_perda, 'Sem motivo') as motivo, count(*)::int as qtd
      from clientes where etapa = 'desqualificado' and etapa_em > now() - make_interval(days => ${dias})
      group by 1 order by 2 desc`;
    const porResponsavel = await db`
      select coalesce(p.nome, 'Sem responsável') as nome,
        count(*)::int as leads,
        count(*) filter (where c.primeiro_contato_em is not null or c.etapa <> 'novo')::int as atendidos,
        count(*) filter (where c.etapa in ('qualificado','orcamento','ganho'))::int as qualificados,
        count(*) filter (where c.etapa = 'desqualificado')::int as desqualificados,
        count(*) filter (where c.etapa = 'ganho')::int as fechados,
        percentile_cont(0.5) within group (order by extract(epoch from (c.primeiro_contato_em - coalesce(c.ciclo_em, c.criado_em))) / 3600)
          filter (where c.primeiro_contato_em is not null) as horas_resposta
      from clientes c left join fin_pessoas p on p.id = c.responsavel_id
      where c.etapa is not null and coalesce(c.ciclo_em, c.criado_em) > now() - make_interval(days => ${dias})
      group by 1 order by 2 desc`;
    const porOrigem = await db`
      select coalesce(origem, 'Não informado') as nome, count(*)::int as leads,
        count(*) filter (where etapa in ('qualificado','orcamento','ganho'))::int as qualificados,
        count(*) filter (where etapa = 'ganho')::int as fechados
      from clientes where etapa is not null and coalesce(ciclo_em, criado_em) > now() - make_interval(days => ${dias})
      group by 1 order by 2 desc`;
    const pessoas = await db`select id, nome from fin_pessoas where ativo order by nome`;
    return NextResponse.json({ dias, leads, numeros: n, motivos, porResponsavel, porOrigem, pessoas });
  } catch (e) {
    return erroBanco(e);
  }
}
