import "server-only";
import type postgres from "postgres";
import type { AcertoTecnico } from "./acertos";
import { diaServico } from "./tecnicosServidor";

// Conta de cada pessoa da equipe: comissão dos serviços concluídos e salários, menos os vales, as retiradas e o que já foi pago.
type Sql = postgres.Sql;

const reData = /^\d{4}-\d{2}-\d{2}$/;

/** Acertos com o valor e a data do Financeiro quando há lançamento ligado (se editar lá, muda aqui). */
const itens = (db: Sql | postgres.TransactionSql) => db`
  select a.id, a.pessoa_id, a.tipo, coalesce(l.valor, a.valor) as valor, coalesce(l.data, a.data) as data,
    coalesce(a.descricao, l.descricao) as descricao, a.lancamento_id is not null as no_financeiro
  from tecnico_acertos a left join fin_lancamentos l on l.id = a.lancamento_id`;

export async function lerAcertos(db: Sql, pessoaId?: number): Promise<AcertoTecnico[]> {
  return db<AcertoTecnico[]>`
    with itens as (${itens(db)}),
    atual as (select date_trunc('month', now() at time zone 'America/Araguaina')::date as mes),
    faixas as (
      select r.pessoa_id, r.desde, r.salario, r.comissao_geral_pct,
        lead(r.desde) over (partition by r.pessoa_id order by r.desde) as ate
      from pessoa_remuneracao r, atual where r.desde <= atual.mes
    ),
    salarios as (
      select f.pessoa_id, sum(f.salario) as total, count(*) filter (where f.salario > 0)::int as meses
      from faixas f, atual, generate_series(f.desde, coalesce(f.ate - interval '1 month', atual.mes), interval '1 month') g group by 1
    ),
    comissoes as (
      select pessoa_id, sum(valor) as total from (
        select t.pessoa_id, t.comissao_valor as valor
        from ordem_tecnicos t join ordens o on o.id = t.ordem_id where o.status = 'concluido'
        union all
        select f.pessoa_id, round(o.valor_total * f.comissao_geral_pct / 100, 2)
        from faixas f join ordens o on o.status = 'concluido' and ${diaServico(db)} >= f.desde and (f.ate is null or ${diaServico(db)} < f.ate)
        where f.comissao_geral_pct > 0
      ) x group by 1
    ),
    contas as (
      select p.id, p.nome, p.cargo, p.tecnico, p.comissao_pct, coalesce(c.total, 0) as comissao,
        coalesce(s.total, 0) as salarios, coalesce(s.meses, 0) as meses,
        coalesce(h.salario, 0) as salario, coalesce(h.comissao_geral_pct, 0) as comissao_geral_pct,
        coalesce((select sum(i.valor) from itens i where i.pessoa_id = p.id and i.tipo = 'vale'), 0) as vales,
        coalesce((select sum(i.valor) from itens i where i.pessoa_id = p.id and i.tipo = 'pagamento'), 0) as pago, p.gastos_retirada,
        case when p.gastos_retirada then coalesce((select sum(l.valor) from fin_lancamentos l
          where l.tipo = 'despesa' and l.centro = 'pessoal' and l.pessoa_id = p.id and l.status = 'pago'
            and l.data <= (now() at time zone 'America/Araguaina')::date
            and not exists (select 1 from tecnico_acertos a where a.lancamento_id = l.id)), 0) else 0 end as retiradas
      from fin_pessoas p left join comissoes c on c.pessoa_id = p.id
        left join salarios s on s.pessoa_id = p.id
        left join faixas h on h.pessoa_id = p.id and h.ate is null
      where (c.total > 0 or s.total > 0 or h.comissao_geral_pct > 0 or exists (select 1 from itens i where i.pessoa_id = p.id))
        ${pessoaId ? db`and p.id = ${pessoaId}` : db``}
    )
    select k.id, k.nome, k.cargo, k.tecnico, k.comissao_pct::float8 as comissao_pct, k.salario::float8 as salario,
      k.comissao_geral_pct::float8 as comissao_geral_pct, k.salarios::float8 as salarios, k.meses, k.comissao::float8 as comissao, k.vales::float8 as vales,
      k.pago::float8 as pago, k.gastos_retirada, k.retiradas::float8 as retiradas,
      (k.comissao + k.salarios - k.vales - k.pago - k.retiradas)::float8 as falta,
      coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'tipo', i.tipo, 'valor', i.valor, 'data', to_char(i.data, 'YYYY-MM-DD'),
          'descricao', i.descricao, 'no_financeiro', i.no_financeiro) order by i.data desc, i.id desc)
        from itens i where i.pessoa_id = k.id), '[]'::jsonb) as itens,
      coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'valor', l.valor, 'data', to_char(l.data, 'YYYY-MM-DD'), 'descricao', l.descricao)
          order by l.data desc, l.id desc)
        from fin_lancamentos l where l.tipo = 'despesa' and l.pessoa_id = k.id
          and not exists (select 1 from tecnico_acertos a where a.lancamento_id = l.id)), '[]'::jsonb) as gastos
    from contas k order by k.nome`;
}

/** Registra um vale ou um pagamento. Devolve a mensagem de erro, ou null se deu certo. */
export async function criarAcerto(db: Sql, b: Record<string, unknown>): Promise<string | null> {
  const pessoaId = Number(b.pessoa_id);
  if (!Number.isInteger(pessoaId) || pessoaId <= 0) return "Escolha o técnico.";

  return db.begin(async (tx) => {
    // trava a pessoa: dois toques seguidos não registram o mesmo pagamento duas vezes
    const [p] = await tx<{ nome: string }[]>`select nome from fin_pessoas where id = ${pessoaId} for update`;
    if (!p) return "Técnico não encontrado.";

    if (b.lancamento_id !== undefined) {
      const res = await tx`
        insert into tecnico_acertos (pessoa_id, tipo, valor, data, lancamento_id)
        select ${pessoaId}, 'vale', l.valor, l.data, l.id from fin_lancamentos l
        where l.id = ${Number(b.lancamento_id) || 0} and l.tipo = 'despesa' and l.pessoa_id = ${pessoaId}
        on conflict (lancamento_id) do nothing`;
      return res.count ? null : "Esse gasto não está mais disponível. Atualize a página.";
    }

    const tipo = b.tipo === "vale" || b.tipo === "pagamento" ? b.tipo : null;
    if (!tipo) return "Escolha se é vale ou pagamento.";
    const valor = Math.round(Number(b.valor) * 100) / 100;
    if (!Number.isFinite(valor) || valor <= 0) return "Informe um valor maior que zero.";
    const data = typeof b.data === "string" && reData.test(b.data) && !isNaN(Date.parse(b.data)) ? b.data : null;
    if (!data) return "Informe a data.";
    const descricao = typeof b.descricao === "string" ? b.descricao.trim().slice(0, 120) || null : null;

    if (tipo === "pagamento") {
      const [conta] = await lerAcertos(tx as unknown as Sql, pessoaId);
      if (valor > (conta?.falta ?? 0) + 0.004) return "O valor passa do que falta pagar. Atualize a página e confira.";
    }

    let lancamentoId: number | null = null;
    if (b.financeiro !== false) {
      const quem = Number(b.lancado_por_id) || null;
      if (!quem) return "Toque em quem está registrando.";
      const forma = typeof b.forma_pagamento === "string" ? b.forma_pagamento.slice(0, 40) : null;
      const titulo = `${tipo === "vale" ? "Vale" : "Pagamento"} · ${p.nome}${descricao ? ` · ${descricao}` : ""}`;
      const [l] = await tx<{ id: number }[]>`
        insert into fin_lancamentos (tipo, descricao, valor, data, status, centro, categoria_id, forma_pagamento, lancado_por_id, observacao)
        values ('despesa', ${titulo}, ${valor}, ${data}::date, 'pago', 'empresa',
          (select id from fin_categorias where tipo = 'despesa' and nome ilike 'Funcionários%' order by id limit 1),
          ${forma}, ${quem}, 'Lançado pelo acerto da equipe em Resultados')
        returning id`;
      lancamentoId = l.id;
    }
    await tx`
      insert into tecnico_acertos (pessoa_id, tipo, valor, data, descricao, lancamento_id, criou_lancamento)
      values (${pessoaId}, ${tipo}, ${valor}, ${data}::date, ${descricao}, ${lancamentoId}, ${lancamentoId !== null})`;
    return null;
  });
}
