import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { tipoServico } from "@/lib/sistema/ordens";
import { novoToken } from "@/lib/sistema/ordensServidor";
import { lerTecnicos, salvarTecnicos } from "@/lib/sistema/tecnicosServidor";
import { materiaisDoKitPadrao, sincronizarEstoque } from "@/lib/sistema/estoqueOrdem";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/sis/contratos/:id/visita { agendado_para?: ISO, tecnico_id? }
// Cria a OS da visita (valor zero: já está na mensalidade) com todos os aparelhos do cliente
// e avança a próxima visita do contrato.
export async function POST(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erro: "Contrato inválido." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const d = typeof b.agendado_para === "string" ? new Date(b.agendado_para) : null;
  const agendado = d && !isNaN(d.getTime()) ? d.toISOString() : null;
  const tecnicos = lerTecnicos(b);
  try {
    const db = await banco();
    const ordemId = await db.begin(async (tx) => {
      const [k] = await tx<{ cliente_id: number; nome: string; periodicidade_meses: number; ativo: boolean }[]>`
        select cliente_id, nome, periodicidade_meses, ativo from contratos where id = ${id} for update`;
      if (!k) return null;
      const equips = await tx<{ id: number }[]>`select id from equipamentos where cliente_id = ${k.cliente_id} and ativo order by id`;
      const t = tipoServico("PMOC");
      // kit padrão do PMOC, se houver, vai junto
      const materiais = await materiaisDoKitPadrao(tx, "PMOC", { equipamento_ids: equips.map((e) => e.id) });
      const [o] = await tx<{ id: number }[]>`
        insert into ordens (cliente_id, tipo_servico, descricao, status, agendado_para, equipamento_ids, itens,
          materiais, valor_total, garantia_dias, checklist, contrato_id, token_publico, aprovado_em, observacao_cliente)
        values (${k.cliente_id}, 'PMOC', ${`Visita do contrato: ${k.nome}`}, ${agendado ? "agendado" : "aprovado"}, ${agendado},
          ${equips.map((e) => e.id)},
          ${tx.json([{ descricao: "Visita PMOC (incluída no contrato)", qtd: Math.max(1, equips.length), valor_unit: 0 }])},
          ${tx.json(materiais as never)}, 0, ${t.garantia}, ${tx.json(t.checklist.map((item) => ({ item, feito: false })))}, ${id}, ${novoToken()}, now(),
          'Visita incluída na mensalidade do contrato.')
        returning id`;
      if (tecnicos?.length) await salvarTecnicos(tx, o.id, tecnicos);
      await sincronizarEstoque(tx, o.id);
      await tx`update contratos set proxima_visita = coalesce(proxima_visita, current_date) + make_interval(months => periodicidade_meses)
        where id = ${id}`;
      return o.id;
    });
    if (!ordemId) return NextResponse.json({ erro: "Contrato não encontrado." }, { status: 404 });
    return NextResponse.json({ ok: true, ordem_id: ordemId });
  } catch (e) {
    return erroBanco(e);
  }
}
