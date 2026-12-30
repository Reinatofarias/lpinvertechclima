import "server-only";
import type postgres from "postgres";
import type { AcertoTecnico } from "./acertos";

// Conta de cada técnico: comissão dos serviços concluídos menos os vales e o que já foi pago.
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
    comissoes as (
      select t.pessoa_id, sum(t.comissao_valor) as total
      from ordem_tecnicos t join ordens o on o.id = t.ordem_id where o.status = 'concluido' group by 1
    ),
    contas as (
      select p.id, p.nome, p.comissao_pct, coalesce(c.total, 0) as comissao,
        coalesce((select sum(i.valor) from itens i where i.pessoa_id = p.id and i.tipo = 'vale'), 0) as vales,
        coalesce((select sum(i.valor) from itens i where i.pessoa_id = p.id and i.tipo = 'pagamento'), 0) as pago
      from fin_pessoas p left join comissoes c on c.pessoa_id = p.id
      where (c.total > 0 or exists (select 1 from itens i where i.pessoa_id = p.id))
        ${pessoaId ? db`and p.id = ${pessoaId}` : db``}
    )
    select k.id, k.nome, k.comissao_pct::float8 as comissao_pct, k.comissao::float8 as comissao, k.vales::float8 as vales,
      k.pago::float8 as pago, (k.comissao - k.vales - k.pago)::float8 as falta,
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
      const titulo = `${tipo === "vale" ? "Vale" : "Pagamento de comissão"} · ${p.nome}${descricao ? ` · ${descricao}` : ""}`;
      const [l] = await tx<{ id: number }[]>`
        insert into fin_lancamentos (tipo, descricao, valor, data, status, centro, categoria_id, forma_pagamento, lancado_por_id, observacao)
        values ('despesa', ${titulo}, ${valor}, ${data}::date, 'pago', 'empresa',
          (select id from fin_categorias where tipo = 'despesa' and nome ilike 'Funcionários%' order by id limit 1),
          ${forma}, ${quem}, 'Lançado pelo acerto de comissão em Resultados')
        returning id`;
      lancamentoId = l.id;
    }
    await tx`
      insert into tecnico_acertos (pessoa_id, tipo, valor, data, descricao, lancamento_id, criou_lancamento)
      values (${pessoaId}, ${tipo}, ${valor}, ${data}::date, ${descricao}, ${lancamentoId}, ${lancamentoId !== null})`;
    return null;
  });
}
