import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessaoCom } from "@/lib/sistema/api";
import { TIPOS_SERVICO } from "@/lib/sistema/ordens";
import { novoToken } from "@/lib/sistema/ordensServidor";
import { calcularComissoes, lerTecnicos, salvarTecnicos } from "@/lib/sistema/tecnicosServidor";
import { registrarServicoNosAparelhos } from "@/lib/sistema/limpezas";

const SEM_CLIENTE = "Cliente não informado";

// POST /api/sis/ordens/de-lancamento { lancamento_id, tipo_servico, cliente, tecnico_ids }
// Uma entrada lançada direto no Financeiro passa a contar como serviço concluído. Usa a mesma entrada
// (não cria outra) e a data dela. A entrada fica sem ordem_id: excluir o serviço não a apaga.
export async function POST(request: Request) {
  const s = await exigirSessaoCom();
  if ("negado" in s) return s.negado;
  if (s.sessao.papel !== "admin") return NextResponse.json({ erro: "Só o administrador pode fazer isso." }, { status: 403 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const lancamentoId = Number(b.lancamento_id);
  if (!Number.isInteger(lancamentoId) || lancamentoId <= 0) return NextResponse.json({ erro: "Entrada inválida." }, { status: 400 });
  const tipo = TIPOS_SERVICO.find((t) => t.nome === b.tipo_servico)?.nome;
  if (!tipo) return NextResponse.json({ erro: "Escolha o tipo de serviço." }, { status: 400 });
  const nome = (typeof b.cliente === "string" && b.cliente.trim().slice(0, 120)) || SEM_CLIENTE;
  const tecnicos = lerTecnicos(b) ?? [];

  try {
    const db = await banco();
    const r = await db.begin(async (tx) => {
      const [l] = await tx<{ descricao: string; valor: number; data: string; pago: boolean; forma_pagamento: string | null; usado: boolean }[]>`
        select l.descricao, l.valor::float8 as valor, to_char(l.data, 'YYYY-MM-DD') as data, l.status = 'pago' as pago, l.forma_pagamento,
          l.ordem_id is not null or exists (select 1 from ordens o where o.lancamento_id = l.id)
            or exists (select 1 from contrato_cobrancas c where c.lancamento_id = l.id) as usado
        from fin_lancamentos l where l.id = ${lancamentoId} and l.tipo = 'receita' for update of l`;
      if (!l) return { erro: "Entrada não encontrada." };
      if (l.usado) return { erro: "Essa entrada já é de um serviço ou de um contrato." };
      const quando = tx`((${l.data}::date + time '12:00') at time zone 'America/Araguaina')`;

      const iguais = await tx<{ id: number }[]>`select id from clientes where lower(trim(nome)) = lower(${nome}) order by id limit 2`;
      if (iguais.length > 1) return { erro: `Há mais de um cliente chamado ${nome}. Escreva o nome completo.` };
      const [cliente] = iguais.length
        ? await tx<{ id: number }[]>`update clientes set status = 'cliente', etapa = 'ganho', etapa_em = case when etapa = 'ganho' then etapa_em else ${quando} end,
            atualizado_em = now() where id = ${iguais[0].id} returning id`
        : await tx<{ id: number }[]>`insert into clientes (nome, status, etapa, etapa_em, criado_em)
            values (${nome}, 'cliente', 'ganho', ${quando}, ${quando}) returning id`;

      const itens = [{ descricao: l.descricao, qtd: 1, valor_unit: l.valor }];
      const [o] = await tx<{ id: number }[]>`
        insert into ordens (cliente_id, tipo_servico, status, itens, valor_total, garantia_dias, token_publico, aprovado_em, concluido_em,
          criado_em, pago, pago_em, forma_pagamento, lancamento_id, criado_por_id)
        values (${cliente.id}, ${tipo}, 'concluido', ${tx.json(itens)}, ${l.valor}, 0, ${novoToken()}, ${quando}, ${quando},
          ${quando}, ${l.pago}, ${l.pago ? quando : null}, ${l.forma_pagamento}, ${lancamentoId}, ${s.sessao.pessoaId})
        returning id`;
      if (tecnicos.length) await salvarTecnicos(tx, o.id, tecnicos);
      await calcularComissoes(tx, o.id, true);
      await registrarServicoNosAparelhos(tx, { id: o.id, cliente_id: cliente.id, tipo_servico: tipo, equipamento_ids: [], data: l.data });
      return { id: o.id };
    });
    return "erro" in r ? NextResponse.json({ erro: r.erro }, { status: 400 }) : NextResponse.json({ ok: true, id: r.id });
  } catch (e) {
    return erroBanco(e);
  }
}
