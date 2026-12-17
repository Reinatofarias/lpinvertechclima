import { NextResponse } from "next/server";
import { excluirOrdens } from "@/lib/sistema/exclusoes";
import { banco } from "@/lib/sistema/db";
import { avancarAte } from "@/lib/sistema/crmServidor";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { assinarRecibo, carregarOrdem, validarOrdem } from "@/lib/sistema/ordensServidor";
import { sincronizarEstoque } from "@/lib/sistema/estoqueOrdem";

type Ctx = { params: Promise<{ id: string }> };
async function idDe(ctx: Ctx) {
  const n = Number((await ctx.params).id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// GET /api/sis/ordens/:id
export async function GET(_r: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Serviço inválido." }, { status: 400 });
  try {
    const db = await banco();
    const ordem = await carregarOrdem(db, { id });
    if (!ordem) return NextResponse.json({ erro: "Serviço não encontrado." }, { status: 404 });
    return NextResponse.json({ ordem });
  } catch (e) {
    return erroBanco(e);
  }
}

// PUT /api/sis/ordens/:id → editar (antes de concluir)
export async function PUT(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Serviço inválido." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const r = validarOrdem(b);
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 });
  const v = r.v;
  try {
    const db = await banco();
    const [atual] = await db<{ status: string }[]>`select status from ordens where id = ${id}`;
    if (!atual) return NextResponse.json({ erro: "Serviço não encontrado." }, { status: 404 });
    if (atual.status === "concluido") {
      return NextResponse.json({ erro: "Serviço concluído não pode ser alterado. Desfaça a conclusão antes." }, { status: 409 });
    }
    // com data marcada, um serviço aprovado passa a "agendado"
    const novoStatus =
      atual.status === "aprovado" && v.agendado_para ? "agendado" : atual.status === "agendado" && !v.agendado_para ? "aprovado" : atual.status;
    const quem = Number(b.criado_por_id) || null;
    const avisos = await db.begin(async (tx) => {
      await tx`
        update ordens set cliente_id = ${v.cliente_id}, tipo_servico = ${v.tipo_servico}, descricao = ${v.descricao},
          agendado_para = ${v.agendado_para}, tecnico_id = ${v.tecnico_id}, equipamento_ids = ${v.equipamento_ids},
          itens = ${tx.json(v.itens as never)}, materiais = ${tx.json(v.materiais as never)}, desconto = ${v.desconto},
          valor_total = ${v.valor_total}, validade_dias = ${v.validade_dias}, garantia_dias = ${v.garantia_dias},
          checklist = ${tx.json(v.checklist as never)}, observacao_cliente = ${v.observacao_cliente}, status = ${novoStatus},
          atualizado_em = now()
        where id = ${id}`;
      // já aprovado e mudou material/peça: o estoque é acertado (devolve o que saiu e tira o novo)
      return sincronizarEstoque(tx, id, { quem });
    });
    return NextResponse.json({ ok: true, avisos });
  } catch (e) {
    return erroBanco(e);
  }
}

// PATCH /api/sis/ordens/:id { acao, ... }
// acoes: aprovar | agendar | iniciar | cancelar | reabrir | checklist | marcar_pago | desfazer_conclusao | assinar | avaliacao
export async function PATCH(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Serviço inválido." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  try {
    const db = await banco();
    const [o] = await db<{ status: string; lancamento_id: number | null; recibo_assinado_em: string | null; pago: boolean; cliente_id: number }[]>`
      select status, lancamento_id, recibo_assinado_em, pago, cliente_id from ordens where id = ${id}`;
    if (!o) return NextResponse.json({ erro: "Serviço não encontrado." }, { status: 404 });
    const erro = (m: string) => NextResponse.json({ erro: m }, { status: 409 });

    switch (b.acao) {
      case "aprovar":
        if (o.status !== "orcamento") return erro("Só orçamentos podem ser aprovados.");
        await db`update ordens set status = case when agendado_para is null then 'aprovado' else 'agendado' end,
          aprovado_em = now(), aprovado_por_nome = coalesce(aprovado_por_nome, 'Equipe'), atualizado_em = now() where id = ${id}`;
        await avancarAte(db, o.cliente_id, "ganho", "Orçamento aprovado");
        break;
      case "agendar": {
        if (["concluido", "cancelado"].includes(o.status)) return erro("Esse serviço já foi encerrado.");
        const d = typeof b.agendado_para === "string" ? new Date(b.agendado_para) : null;
        if (!d || isNaN(d.getTime())) return NextResponse.json({ erro: "Escolha dia e hora." }, { status: 400 });
        const tec = Number(b.tecnico_id) || null;
        await db`update ordens set agendado_para = ${d.toISOString()}, tecnico_id = coalesce(${tec}, tecnico_id),
          status = case when status in ('orcamento','aprovado') then 'agendado' else status end,
          aprovado_em = coalesce(aprovado_em, now()), atualizado_em = now() where id = ${id}`;
        break;
      }
      case "iniciar":
        if (["concluido", "cancelado"].includes(o.status)) return erro("Esse serviço já foi encerrado.");
        await db`update ordens set status = 'em_andamento', aprovado_em = coalesce(aprovado_em, now()), atualizado_em = now() where id = ${id}`;
        break;
      case "cancelar":
        if (o.status === "concluido") return erro("Desfaça a conclusão antes de cancelar.");
        await db`update ordens set status = 'cancelado', atualizado_em = now() where id = ${id}`;
        break;
      case "reabrir":
        if (o.status !== "cancelado") return erro("Só serviços cancelados podem ser reabertos.");
        await db`update ordens set status = 'orcamento', atualizado_em = now() where id = ${id}`;
        break;
      case "checklist": {
        const lista = Array.isArray(b.checklist) ? b.checklist.slice(0, 40) : [];
        const checklist = lista
          .map((c: Record<string, unknown>) => ({ item: String(c?.item ?? "").slice(0, 100), feito: c?.feito === true }))
          .filter((c: { item: string }) => c.item);
        const obs = typeof b.observacao_tecnico === "string" ? b.observacao_tecnico.slice(0, 2000) : null;
        await db`update ordens set checklist = ${db.json(checklist)}, observacao_tecnico = coalesce(${obs}, observacao_tecnico),
          atualizado_em = now() where id = ${id}`;
        break;
      }
      case "marcar_pago": {
        if (o.status !== "concluido") return erro("Conclua o serviço antes.");
        const forma = typeof b.forma_pagamento === "string" ? b.forma_pagamento.slice(0, 40) : null;
        await db.begin(async (tx) => {
          await tx`update ordens set pago = true, pago_em = now(), forma_pagamento = coalesce(${forma}, forma_pagamento),
            atualizado_em = now() where id = ${id}`;
          if (o.lancamento_id) {
            await tx`update fin_lancamentos set status = 'pago', forma_pagamento = coalesce(${forma}, forma_pagamento),
              atualizado_em = now() where id = ${o.lancamento_id}`;
          }
        });
        break;
      }
      case "desfazer_conclusao":
        if (o.status !== "concluido") return erro("O serviço não está concluído.");
        if (o.recibo_assinado_em) return erro("O recibo já foi assinado pelo cliente e não pode mais ser alterado.");
        await db.begin(async (tx) => {
          await tx`update ordens set status = 'em_andamento', concluido_em = null, garantia_ate = null, pago = false,
            pago_em = null, lancamento_id = null, comissao_valor = 0, atualizado_em = now() where id = ${id}`;
          if (o.lancamento_id) await tx`delete from fin_lancamentos where id = ${o.lancamento_id}`;
          // o estoque é acertado no fim (com baixa na aprovação, o material continua fora: o serviço segue aprovado)
        });
        break;
      case "assinar": {
        const msg = await assinarRecibo(db, id, typeof b.nome === "string" ? b.nome.trim() : null, b.assinatura, "presencial");
        if (msg) return NextResponse.json({ erro: msg }, { status: 400 });
        break;
      }
      case "avaliacao":
        await db`update ordens set avaliacao_pedida_em = now() where id = ${id}`;
        break;
      default:
        return NextResponse.json({ erro: "Ação inválida." }, { status: 400 });
    }
    // Baixa/estorno automático conforme o novo status (aprovou → sai; cancelou/voltou a orçamento → volta)
    const avisos = ["aprovar", "agendar", "iniciar", "cancelar", "reabrir", "desfazer_conclusao"].includes(String(b.acao))
      ? await db.begin((tx) => sincronizarEstoque(tx, id, { quem: Number(b.lancado_por_id) || null }))
      : [];
    return NextResponse.json({ ok: true, avisos });
  } catch (e) {
    return erroBanco(e);
  }
}

// DELETE /api/sis/ordens/:id → só orçamentos/cancelados sem financeiro
export async function DELETE(_r: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Serviço inválido." }, { status: 400 });
  try {
    const db = await banco();
    await db.begin((tx) => excluirOrdens(tx, [id]));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
