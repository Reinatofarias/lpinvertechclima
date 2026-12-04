import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { avancarAte } from "@/lib/sistema/crmServidor";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { tipoServico } from "@/lib/sistema/ordens";

type Ctx = { params: Promise<{ id: string }> };
const reData = /^\d{4}-\d{2}-\d{2}$/;

// POST /api/sis/ordens/:id/concluir { pago, forma_pagamento, data, lancado_por_id }
// Conclui o serviço: lança a entrada no financeiro, marca a garantia, atualiza a manutenção
// dos aparelhos, transforma o lead em cliente, calcula a comissão e dá baixa no estoque.
export async function POST(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erro: "Serviço inválido." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const pago = b.pago !== false;
  const forma = typeof b.forma_pagamento === "string" ? b.forma_pagamento.slice(0, 40) : null;
  const data = typeof b.data === "string" && reData.test(b.data) ? b.data : null;
  const lancadoPor = Number(b.lancado_por_id) || null;
  if (!data) return NextResponse.json({ erro: "Informe a data." }, { status: 400 });
  if (!lancadoPor) return NextResponse.json({ erro: "Toque em quem está registrando." }, { status: 400 });
  if (pago && !forma) return NextResponse.json({ erro: "Escolha a forma de pagamento." }, { status: 400 });

  try {
    const db = await banco();
    const erro = await db.begin(async (tx) => {
      const [o] = await tx<{
        status: string;
        cliente_id: number;
        cliente_nome: string;
        tipo_servico: string;
        valor_total: number;
        garantia_dias: number;
        equipamento_ids: number[];
        tecnico_id: number | null;
        itens: Array<{ qtd: number; estoque_item_id?: number | null; descricao: string }>;
      }[]>`
        select o.status, o.cliente_id, c.nome as cliente_nome, o.tipo_servico, o.valor_total::float8 as valor_total,
          o.garantia_dias, o.equipamento_ids, o.tecnico_id, o.itens
        from ordens o join clientes c on c.id = o.cliente_id where o.id = ${id} for update of o`;
      if (!o) return "Serviço não encontrado.";
      if (o.status === "concluido") return "Esse serviço já foi concluído.";
      if (o.status === "cancelado") return "Esse serviço foi cancelado. Reabra antes.";

      // 1. Entrada no financeiro (empresa)
      let lancamentoId: number | null = null;
      if (o.valor_total > 0) {
        const [cat] = await tx<{ id: number }[]>`
          select id from fin_categorias where tipo = 'receita' and nome ilike 'Serviços%' order by id limit 1`;
        const [l] = await tx<{ id: number }[]>`
          insert into fin_lancamentos (tipo, descricao, valor, data, status, centro, categoria_id, forma_pagamento,
            lancado_por_id, observacao, ordem_id, cliente_id)
          values ('receita', ${`OS #${id} · ${o.tipo_servico} · ${o.cliente_nome}`.slice(0, 200)}, ${o.valor_total},
            ${data}::date, ${pago ? "pago" : "pendente"}, 'empresa', ${cat?.id ?? null}, ${forma}, ${lancadoPor},
            'Lançado automaticamente pela ordem de serviço', ${id}, ${o.cliente_id})
          returning id`;
        lancamentoId = l.id;
      }

      // 2. Comissão do técnico
      let pct = 0;
      if (o.tecnico_id) {
        const [t] = await tx<{ pct: number }[]>`select comissao_pct::float8 as pct from fin_pessoas where id = ${o.tecnico_id}`;
        pct = t?.pct ?? 0;
      }

      // 3. A OS
      await tx`
        update ordens set status = 'concluido', concluido_em = now(),
          garantia_ate = case when garantia_dias > 0 then ${data}::date + garantia_dias else null end,
          pago = ${pago || o.valor_total === 0}, pago_em = ${pago || o.valor_total === 0 ? tx`now()` : null},
          forma_pagamento = ${forma}, lancamento_id = ${lancamentoId}, comissao_pct = ${pct},
          comissao_valor = round(${o.valor_total}::numeric * ${pct}::numeric / 100, 2),
          aprovado_em = coalesce(aprovado_em, now()), atualizado_em = now()
        where id = ${id}`;

      // 4. Aparelhos: data da última manutenção / instalação
      if (o.equipamento_ids?.length) {
        if (o.tipo_servico === "Instalação") {
          await tx`update equipamentos set instalado_em = coalesce(instalado_em, ${data}::date),
            ultima_manutencao = ${data}::date, lembrete_enviado_em = null where id = any(${o.equipamento_ids})`;
        } else if (tipoServico(o.tipo_servico).atualizaManutencao) {
          await tx`update equipamentos set ultima_manutencao = ${data}::date, lembrete_enviado_em = null
            where id = any(${o.equipamento_ids})`;
        }
      }

      // 5. Lead vira cliente
      await tx`update clientes set status = 'cliente', atualizado_em = now() where id = ${o.cliente_id} and status <> 'cliente'`;
      await avancarAte(tx, o.cliente_id, "ganho", "Serviço concluído");

      // 6. Baixa no estoque das peças usadas
      for (const it of o.itens ?? []) {
        if (!it.estoque_item_id || !(it.qtd > 0)) continue;
        const upd = await tx`update estoque_itens set quantidade = quantidade - ${it.qtd} where id = ${it.estoque_item_id} returning id`;
        if (upd.length) {
          await tx`insert into estoque_mov (item_id, tipo, quantidade, ordem_id, data, lancado_por_id, observacao)
            values (${it.estoque_item_id}, 'saida', ${it.qtd}, ${id}, ${data}::date, ${lancadoPor}, ${`OS #${id}`})`;
        }
      }
      return null;
    });
    if (erro) return NextResponse.json({ erro }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
