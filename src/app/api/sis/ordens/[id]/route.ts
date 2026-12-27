import { NextResponse, after } from "next/server";
import type { TransactionSql } from "postgres";
import { excluirOrdens } from "@/lib/sistema/exclusoes";
import { banco } from "@/lib/sistema/db";
import { avancarAte, moverEtapa, recuarSeNaoFechou } from "@/lib/sistema/crmServidor";
import { erroBanco, exigirSessao, exigirSessaoCom } from "@/lib/sistema/api";
import { acertarAutomatico } from "@/lib/sistema/limpezas";
import { avisarTecnicos } from "@/lib/sistema/avisosTecnico";
import { partesValidas } from "@/lib/sistema/tecnicos";
import { lerTecnicos, salvarTecnicos } from "@/lib/sistema/tecnicosServidor";
import { assinarRecibo, carregarOrdem, semDinheiroInterno, validarOrdem } from "@/lib/sistema/ordensServidor";
import { TOTAL_PASSOS, esperaDepois } from "@/lib/sistema/followup";
import { sincronizarEstoque } from "@/lib/sistema/estoqueOrdem";

type Ctx = { params: Promise<{ id: string }> };
async function idDe(ctx: Ctx) {
  const n = Number((await ctx.params).id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// GET /api/sis/ordens/:id
export async function GET(_r: Request, ctx: Ctx) {
  const s = await exigirSessaoCom();
  if ("negado" in s) return s.negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Serviço inválido." }, { status: 400 });
  try {
    const db = await banco();
    const ordem = await carregarOrdem(db, { id });
    if (!ordem) return NextResponse.json({ erro: "Serviço não encontrado." }, { status: 404 });
    return NextResponse.json({ ordem: s.sessao.papel === "admin" ? ordem : semDinheiroInterno(ordem) });
  } catch (e) {
    return erroBanco(e);
  }
}

// PUT /api/sis/ordens/:id → editar (antes de concluir)
export async function PUT(request: Request, ctx: Ctx) {
  const s = await exigirSessaoCom();
  if ("negado" in s) return s.negado;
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
    const [atual] = await db<{ status: string; agendado_para: Date | null; cliente_id: number }[]>`select status, agendado_para, cliente_id from ordens where id = ${id}`;
    if (!atual) return NextResponse.json({ erro: "Serviço não encontrado." }, { status: 404 });
    if (atual.status === "concluido") {
      return NextResponse.json({ erro: "Serviço concluído não pode ser alterado. Desfaça a conclusão antes." }, { status: 409 });
    }
    // com data marcada, um serviço aprovado passa a "agendado"
    const novoStatus =
      atual.status === "aprovado" && v.agendado_para ? "agendado" : atual.status === "agendado" && !v.agendado_para ? "aprovado" : atual.status;
    const quem = Number(b.criado_por_id) || null;
    const remarcado = (atual.agendado_para?.toISOString() ?? null) !== v.agendado_para;
    let novos: number[] = [];
    const avisos = await db.begin(async (tx) => {
      await tx`
        update ordens set cliente_id = ${v.cliente_id}, tipo_servico = ${v.tipo_servico}, descricao = ${v.descricao},
          agendado_para = ${v.agendado_para}, confirmacao_enviada_em = case when ${remarcado} then null else confirmacao_enviada_em end, equipamento_ids = ${v.equipamento_ids},
          itens = ${tx.json(v.itens as never)}, materiais = ${tx.json(v.materiais as never)}, desconto = ${v.desconto},
          valor_total = ${v.valor_total}, validade_dias = ${v.validade_dias}, garantia_dias = ${v.garantia_dias},
          checklist = ${tx.json(v.checklist as never)}, observacao_cliente = ${v.observacao_cliente}, status = ${novoStatus},
          atualizado_em = now()
        where id = ${id}`;
      if (v.tecnicos) novos = await salvarTecnicos(tx, id, v.tecnicos);
      // já aprovado e mudou material/peça: o estoque é acertado (devolve o que saiu e tira o novo)
      return sincronizarEstoque(tx, id, { quem });
    });
    // trocou o cliente do serviço: o funil acompanha os dois
    if (atual.cliente_id !== v.cliente_id && atual.status !== "cancelado") {
      await avancarAte(db, v.cliente_id, novoStatus === "orcamento" ? "orcamento" : "ganho", `Serviço nº ${id} passado para este cliente`);
      await recuarSeNaoFechou(db, atual.cliente_id, `Serviço nº ${id} passado para outro cliente`);
    }
    after(() => avisarTecnicos(db, id, { novos, remarcado, autor: s.sessao.pessoaId }).catch(() => 0));
    return NextResponse.json({ ok: true, avisos });
  } catch (e) {
    return erroBanco(e);
  }
}

// PATCH /api/sis/ordens/:id { acao, ... }
// acoes: aprovar | agendar | iniciar | cancelar | reabrir | checklist | marcar_pago | desfazer_conclusao | assinar | avaliacao | tecnicos | confirmacao |
//        enviado | retomada | adiar_followup | encerrar_followup
export async function PATCH(request: Request, ctx: Ctx) {
  const s = await exigirSessaoCom();
  if ("negado" in s) return s.negado;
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

    const registrarContato = async (tx: TransactionSql, tipo: "whatsapp" | "ligacao", texto: string) => {
      await tx`insert into crm_atividades (cliente_id, tipo, texto, usuario, pessoa_id)
        values (${o.cliente_id}, ${tipo}, ${texto}, ${s.sessao.nome}, ${s.sessao.pessoaId})`;
      await tx`update clientes set ultimo_contato_em = now(), primeiro_contato_em = coalesce(primeiro_contato_em, now()),
        responsavel_id = coalesce(responsavel_id, ${s.sessao.pessoaId}) where id = ${o.cliente_id}`;
    };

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
        const tecs = lerTecnicos(b);
        const iso = d.toISOString();
        const [antes] = await db<{ mudou: boolean }[]>`select agendado_para is distinct from ${iso}::timestamptz as mudou from ordens where id = ${id}`;
        const novos = await db.begin(async (tx) => {
          await tx`update ordens set agendado_para = ${iso},
            confirmacao_enviada_em = case when ${antes.mudou} then null else confirmacao_enviada_em end,
            status = case when status in ('orcamento','aprovado') then 'agendado' else status end,
            aprovado_em = coalesce(aprovado_em, now()), atualizado_em = now() where id = ${id}`;
          return tecs?.length ? salvarTecnicos(tx, id, tecs) : [];
        });
        await avancarAte(db, o.cliente_id, "ganho", "Serviço agendado");
        // estava só aprovado, sem data: para o técnico o serviço é novo agora
        const chegouAgora = ["orcamento", "aprovado"].includes(o.status);
        after(async () => {
          const todos = chegouAgora
            ? (await db<{ pessoa_id: number }[]>`select pessoa_id from ordem_tecnicos where ordem_id = ${id}`).map((t) => t.pessoa_id)
            : novos;
          await avisarTecnicos(db, id, { novos: todos, remarcado: antes.mudou, autor: s.sessao.pessoaId }).catch(() => 0);
        });
        break;
      }
      case "iniciar":
        if (["concluido", "cancelado"].includes(o.status)) return erro("Esse serviço já foi encerrado.");
        await db`update ordens set status = 'em_andamento', aprovado_em = coalesce(aprovado_em, now()), atualizado_em = now() where id = ${id}`;
        await avancarAte(db, o.cliente_id, "ganho", "Serviço iniciado");
        break;
      case "cancelar":
        if (o.status === "concluido") return erro("Desfaça a conclusão antes de cancelar.");
        await db`update ordens set status = 'cancelado', atualizado_em = now() where id = ${id}`;
        await recuarSeNaoFechou(db, o.cliente_id, `Serviço nº ${id} cancelado`);
        break;
      case "reabrir":
        if (o.status !== "cancelado") return erro("Só serviços cancelados podem ser reabertos.");
        await db`update ordens set status = 'orcamento', motivo_perda = null, retomadas = 0,
          proxima_retomada = (now() at time zone 'America/Araguaina')::date + 1, atualizado_em = now() where id = ${id}`;
        await avancarAte(db, o.cliente_id, "orcamento", "Orçamento reaberto");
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
          await tx`update ordem_tecnicos set valor_parte = 0, comissao_valor = 0 where ordem_id = ${id}`;
          if (o.lancamento_id) await tx`delete from fin_lancamentos where id = ${o.lancamento_id}`;
          await acertarAutomatico(tx, o.cliente_id);
          // o estoque é acertado no fim (com baixa na aprovação, o material continua fora: o serviço segue aprovado)
        });
        break;
      case "assinar": {
        const msg = await assinarRecibo(db, id, typeof b.nome === "string" ? b.nome.trim() : null, b.assinatura, "presencial");
        if (msg) return NextResponse.json({ erro: msg }, { status: 400 });
        break;
      }
      case "tecnicos": {
        const lista = lerTecnicos(b) ?? [];
        const comPartes = lista.some((t) => t.parte !== undefined && t.parte !== null);
        if (s.sessao.papel !== "admin" && (comPartes || o.status === "concluido")) {
          return NextResponse.json({ erro: "Só o administrador muda a divisão ou os técnicos de um serviço concluído." }, { status: 403 });
        }
        if (o.status === "cancelado") return erro("Esse serviço foi cancelado.");
        if (!partesValidas(lista.map((t) => t.parte ?? null))) {
          return NextResponse.json({ erro: "A divisão entre os técnicos precisa somar 100%." }, { status: 400 });
        }
        const novos = await db.begin((tx) => salvarTecnicos(tx, id, lista));
        after(() => avisarTecnicos(db, id, { novos, remarcado: false, autor: s.sessao.pessoaId }).catch(() => 0));
        break;
      }
      case "confirmacao":
        await db`update ordens set confirmacao_enviada_em = now() where id = ${id}`;
        break;
      case "enviado":
        // enviou (ou reenviou) o link: a cadência conta a partir daqui enquanto nenhum contato foi feito
        if (o.status !== "orcamento") break;
        await db.begin(async (tx) => {
          await tx`update ordens set enviado_em = now(), proxima_retomada = case when retomadas = 0
            then (now() at time zone 'America/Araguaina')::date + 1 else proxima_retomada end where id = ${id}`;
          await registrarContato(tx, "whatsapp", `Orçamento nº ${id} enviado`);
        });
        break;
      case "retomada": {
        if (o.status !== "orcamento") return erro("Esse orçamento já teve resposta.");
        const canal = b.canal === "ligacao" ? "ligacao" : "whatsapp";
        await db.begin(async (tx) => {
          // trava a linha: dois toques juntos, ou mensagem e ligação no mesmo dia, contam como um contato
          const [f] = await tx<{ retomadas: number; hoje: boolean }[]>`
            select retomadas, coalesce((retomada_em at time zone 'America/Araguaina')::date = (now() at time zone 'America/Araguaina')::date, false) as hoje
            from ordens where id = ${id} for update`;
          const n = f.hoje && f.retomadas > 0 ? f.retomadas : f.retomadas + 1;
          await tx`update ordens set retomada_em = now(), retomadas = ${n},
            proxima_retomada = (now() at time zone 'America/Araguaina')::date + ${esperaDepois(n)}::int where id = ${id}`;
          await registrarContato(tx, canal, `Follow-up ${Math.min(n, TOTAL_PASSOS)} de ${TOTAL_PASSOS} do orçamento nº ${id}`);
          // o "Retornar em" que já chegou foi cumprido
          await tx`update clientes set proximo_contato = null where id = ${o.cliente_id}
            and proximo_contato <= (now() at time zone 'America/Araguaina')::date`;
        });
        break;
      }
      case "adiar_followup": {
        if (o.status !== "orcamento") return erro("Esse orçamento já teve resposta.");
        const dia = typeof b.data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.data) && new Date(`${b.data}T00:00:00Z`).toJSON()?.startsWith(b.data) ? b.data : null;
        const [v] = dia ? await db<{ ok: boolean }[]>`select ${dia}::date > (now() at time zone 'America/Araguaina')::date as ok` : [{ ok: false }];
        if (!v.ok) return NextResponse.json({ erro: "Escolha um dia a partir de amanhã." }, { status: 400 });
        await db.begin(async (tx) => {
          await tx`update ordens set proxima_retomada = ${dia}::date where id = ${id}`;
          await tx`update clientes set proximo_contato = null where id = ${o.cliente_id}`;
          await tx`insert into crm_atividades (cliente_id, tipo, texto, usuario, pessoa_id)
            values (${o.cliente_id}, 'nota', ${`Falar de novo sobre o orçamento nº ${id} em ${dia!.split("-").reverse().join("/")}`}, ${s.sessao.nome}, ${s.sessao.pessoaId})`;
        });
        break;
      }
      case "encerrar_followup": {
        if (o.status !== "orcamento") return erro("Esse orçamento já teve resposta.");
        const motivo = typeof b.motivo === "string" ? b.motivo.trim().slice(0, 200) : "";
        if (motivo.length < 3) return NextResponse.json({ erro: "Diga por que não fechou." }, { status: 400 });
        await db.begin(async (tx) => {
          await tx`update ordens set status = 'cancelado', motivo_perda = ${motivo}, atualizado_em = now() where id = ${id}`;
          await tx`insert into crm_atividades (cliente_id, tipo, texto, usuario, pessoa_id)
            values (${o.cliente_id}, 'nota', ${`Orçamento nº ${id} não fechou: ${motivo}`}, ${s.sessao.nome}, ${s.sessao.pessoaId})`;
          // só desqualifica quem não tem outro orçamento, serviço ou contrato
          const [{ outro }] = await tx<{ outro: boolean }[]>`
            select exists(select 1 from ordens where cliente_id = ${o.cliente_id} and status <> 'cancelado')
              or exists(select 1 from contratos where cliente_id = ${o.cliente_id} and ativo) as outro`;
          if (!outro) await moverEtapa(tx, o.cliente_id, "desqualificado", { usuario: s.sessao.nome, pessoaId: s.sessao.pessoaId }, motivo);
        });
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
    await db.begin(async (tx) => {
      const [o] = await tx<{ cliente_id: number }[]>`select cliente_id from ordens where id = ${id}`;
      await excluirOrdens(tx, [id]);
      if (o) {
        await acertarAutomatico(tx, o.cliente_id);
        await recuarSeNaoFechou(tx, o.cliente_id, `Serviço nº ${id} excluído`);
      }
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
