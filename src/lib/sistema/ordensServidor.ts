import "server-only";
import { proximoFollowup, situacaoFollowup } from "./followupServidor";
import { randomBytes } from "node:crypto";
import type postgres from "postgres";
import { totalItens, type ItemOrdem, type Ordem, type OrdemPublica, type ChecklistItem } from "./ordens";
import { nomeEquipamento } from "./clientes";
import { lerTecnicos, nomesTecnicos, temTecnico } from "./tecnicosServidor";
import { partesValidas } from "./tecnicos";
import { limparMateriais, type MaterialOrdem, type MaterialVisto } from "./materiais";

type Sql = ReturnType<typeof postgres>;

export const novoToken = () => randomBytes(18).toString("base64url");

const txt = (x: unknown, max = 500) => {
  const s = typeof x === "string" ? x.trim().slice(0, max) : "";
  return s || null;
};

export function validarOrdem(b: Record<string, unknown>) {
  const cliente_id = Number(b.cliente_id);
  if (!Number.isInteger(cliente_id) || cliente_id <= 0) return { ok: false as const, erro: "Escolha o cliente." };
  const tipo_servico = txt(b.tipo_servico, 60);
  if (!tipo_servico) return { ok: false as const, erro: "Escolha o tipo de serviço." };
  const itensBrutos = Array.isArray(b.itens) ? b.itens : [];
  const itens: ItemOrdem[] = itensBrutos
    .slice(0, 60)
    .map((i: Record<string, unknown>) => ({
      descricao: String(i?.descricao ?? "").trim().slice(0, 120),
      qtd: Math.max(0, Math.round(Number(i?.qtd) * 1000) / 1000 || 0),
      valor_unit: Math.max(0, Math.round(Number(i?.valor_unit) * 100) / 100 || 0),
      estoque_item_id: Number.isInteger(Number(i?.estoque_item_id)) && Number(i?.estoque_item_id) > 0 ? Number(i.estoque_item_id) : null,
    }))
    .filter((i) => i.descricao && i.qtd > 0);
  const desconto = Math.max(0, Math.round(Number(b.desconto) * 100) / 100 || 0);
  const valor_total = Math.max(0, Math.round((totalItens(itens) - desconto) * 100) / 100);
  const equipamento_ids = (Array.isArray(b.equipamento_ids) ? b.equipamento_ids : [])
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 50);
  const tecnicos = lerTecnicos(b);
  if (tecnicos && !partesValidas(tecnicos.map((t) => t.parte ?? null))) {
    return { ok: false as const, erro: "A divisão entre os técnicos precisa somar 100%." };
  }
  const ag = typeof b.agendado_para === "string" && b.agendado_para ? new Date(b.agendado_para) : null;
  const agendado_para = ag && !isNaN(ag.getTime()) ? ag.toISOString() : null;
  const checklist: ChecklistItem[] = (Array.isArray(b.checklist) ? b.checklist : [])
    .slice(0, 40)
    .map((c: Record<string, unknown>) => ({ item: String(c?.item ?? "").slice(0, 100), feito: c?.feito === true }))
    .filter((c) => c.item);
  return {
    ok: true as const,
    v: {
      cliente_id,
      tipo_servico,
      descricao: txt(b.descricao, 1000),
      itens,
      desconto,
      valor_total,
      equipamento_ids,
      tecnicos,
      agendado_para,
      validade_dias: Math.min(Math.max(Number(b.validade_dias) || 7, 1), 90),
      garantia_dias: Math.min(Math.max(Math.round(Number(b.garantia_dias)) || 0, 0), 1825),
      checklist,
      observacao_cliente: txt(b.observacao_cliente, 1000),
      materiais: limparMateriais(b.materiais),
      contrato_id: Number.isInteger(Number(b.contrato_id)) && Number(b.contrato_id) > 0 ? Number(b.contrato_id) : null,
    },
  };
}

const SELECT = (db: Sql) => db`
  select o.id, o.cliente_id, c.nome as cliente_nome, c.telefone as cliente_telefone, c.endereco as cliente_endereco,
    c.bairro as cliente_bairro, c.cidade as cliente_cidade,
    o.tipo_servico, o.descricao, o.status, o.agendado_para, o.tecnico_id, ${nomesTecnicos(db)} as tecnico_nome, o.equipamento_ids,
    o.itens, o.desconto::float8 as desconto, o.valor_total::float8 as valor_total, o.forma_pagamento, o.validade_dias,
    o.garantia_dias, to_char(o.garantia_ate, 'YYYY-MM-DD') as garantia_ate, o.checklist, o.observacao_cliente,
    o.observacao_tecnico, o.concluido_em, o.lancamento_id, o.pago, o.pago_em, o.token_publico, o.aprovado_em,
    o.aprovado_por_nome, o.recibo_assinado_em, o.recibo_assinado_por, o.avaliacao_pedida_em,
    o.comissao_valor::float8 as comissao_valor, o.custo_material::float8 as custo_material,
    o.estoque_baixado_em, o.criado_em, o.contrato_id,
    o.confirmacao_enviada_em, o.retomada_em, o.retomadas, o.enviado_em, o.visto_em, o.motivo_perda,
    ${situacaoFollowup(db)} as followup, to_char(${proximoFollowup(db)}, 'YYYY-MM-DD') as proximo_followup,
    coalesce((select jsonb_agg(jsonb_build_object('id', t.pessoa_id, 'nome', p.nome, 'parte_pct', t.parte_pct,
        'comissao_pct', t.comissao_pct, 'valor_parte', t.valor_parte, 'comissao_valor', t.comissao_valor)
        order by t.posicao, t.pessoa_id)
      from ordem_tecnicos t join fin_pessoas p on p.id = t.pessoa_id where t.ordem_id = o.id), '[]'::jsonb) as tecnicos
  from ordens o
  join clientes c on c.id = o.cliente_id`;

export async function listarOrdens(
  db: Sql,
  f: { status?: string | null; de?: string | null; ate?: string | null; tecnico?: number | null; cliente?: number | null; semData?: boolean },
) {
  return db<Ordem[]>`
    ${SELECT(db)}
    where true
    ${f.status === "abertas" ? db`and o.status in ('orcamento','aprovado','agendado','em_andamento')` : f.status ? db`and o.status = ${f.status}` : db``}
    ${f.de ? db`and o.agendado_para >= ${f.de}` : db``}
    ${f.ate ? db`and o.agendado_para < ${f.ate}` : db``}
    ${f.semData ? db`and o.agendado_para is null` : db``}
    ${f.tecnico ? db`and ${temTecnico(db, f.tecnico)}` : db``}
    ${f.cliente ? db`and o.cliente_id = ${f.cliente}` : db``}
    order by coalesce(o.agendado_para, o.criado_em) ${f.de ? db`asc` : db`desc`}
    limit 500`;
}

export async function carregarOrdem(db: Sql, onde: { id?: number; token?: string }) {
  const [o] = await db<Ordem[]>`
    ${SELECT(db)}
    where ${onde.id ? db`o.id = ${onde.id}` : db`o.token_publico = ${onde.token ?? "-"}`}`;
  if (!o) return null;
  // a imagem da assinatura só é lida aqui (a lista não precisa dela)
  const [{ recibo_assinatura, materiais: brutos }] = await db<{ recibo_assinatura: string | null; materiais: MaterialOrdem[] }[]>`
    select recibo_assinatura, materiais from ordens where id = ${o.id}`;
  const materiais = await verMateriais(db, brutos ?? []);
  const fotos = await db<{ id: number; etapa: string }[]>`
    select id, etapa from ordem_fotos where ordem_id = ${o.id} order by etapa, id`;
  const equipamentos = o.equipamento_ids?.length
    ? await db<{ id: number; tipo: string; marca: string | null; btus: number | null; local: string | null }[]>`
        select id, tipo, marca, btus, local from equipamentos where id = any(${o.equipamento_ids}) order by id`
    : [];
  return { ...o, recibo_assinatura, fotos, equipamentos, materiais };
}

/** O técnico não recebe comissão, divisão nem custo dos outros. */
export function semDinheiroInterno<T extends Ordem>(o: T): T {
  return {
    ...o,
    comissao_valor: 0,
    custo_material: 0,
    tecnicos: o.tecnicos.map((t) => ({ id: t.id, nome: t.nome, parte_pct: null })),
  };
}

export function paraPublica(o: NonNullable<Awaited<ReturnType<typeof carregarOrdem>>>): OrdemPublica {
  return {
    numero: o.id,
    tipo_servico: o.tipo_servico,
    descricao: o.descricao,
    status: o.status,
    cliente_nome: o.cliente_nome,
    endereco: [o.cliente_endereco, o.cliente_bairro, o.cliente_cidade].filter(Boolean).join(", ") || null,
    agendado_para: o.agendado_para,
    tecnico_nome: o.tecnico_nome,
    itens: o.itens.map((i) => ({ descricao: i.descricao, qtd: i.qtd, valor_unit: i.valor_unit })),
    desconto: o.desconto,
    valor_total: o.valor_total,
    forma_pagamento: o.forma_pagamento,
    validade_dias: o.validade_dias,
    garantia_dias: o.garantia_dias,
    garantia_ate: o.garantia_ate,
    checklist: o.checklist,
    observacao_cliente: o.observacao_cliente,
    criado_em: o.criado_em,
    concluido_em: o.concluido_em,
    pago: o.pago,
    pago_em: o.pago_em,
    aprovado_em: o.aprovado_em,
    aprovado_por_nome: o.aprovado_por_nome,
    recibo_assinado_em: o.recibo_assinado_em,
    recibo_assinado_por: o.recibo_assinado_por,
    recibo_assinatura: o.recibo_assinatura ?? null,
    equipamentos: o.equipamentos.map((e) => nomeEquipamento(e)),
    // sem custo nem preço: o cliente vê só o que vai ser usado
    materiais: o.materiais.map((m) => ({ nome: m.nome, unidade: m.unidade, qtd: m.qtd })),
    fotos: o.fotos,
  };
}

/** Salva a assinatura do recibo (no celular do técnico ou pelo link do cliente). */
export async function assinarRecibo(
  db: Sql,
  id: number,
  nome: string | null,
  assinatura: unknown,
  ip: string | null,
): Promise<string | null> {
  if (!nome || nome.length < 2) return "Escreva o seu nome.";
  if (typeof assinatura !== "string" || !assinatura.startsWith("data:image/png;base64,") || assinatura.length > 400_000) {
    return "Faça a assinatura no quadro.";
  }
  return db.begin(async (tx) => {
    const [o] = await tx<{ status: string; pago: boolean; recibo_assinado_em: string | null }[]>`
      select status, pago, recibo_assinado_em from ordens where id = ${id} for update`;
    if (!o) return "Serviço não encontrado.";
    if (o.recibo_assinado_em) return "Este recibo já foi assinado.";
    if (o.status !== "concluido") return "O serviço ainda não foi concluído.";
    if (!o.pago) return "O pagamento ainda não foi confirmado.";
    await tx`
      update ordens set recibo_assinado_em = now(), recibo_assinado_por = ${nome.slice(0, 120)},
        recibo_assinatura = ${assinatura}, recibo_assinatura_ip = ${ip}, atualizado_em = now()
      where id = ${id}`;
    return null;
  });
}

/** Junta nome, unidade, saldo e custo de cada material (itens apagados do estoque somem da lista). */
export async function verMateriais(db: Sql, lista: MaterialOrdem[]): Promise<MaterialVisto[]> {
  if (!lista.length) return [];
  const itens = await db<{ id: number; nome: string; unidade: string; quantidade: number; custo_unit: number }[]>`
    select id, nome, unidade, quantidade::float8 as quantidade, custo_unit::float8 as custo_unit
    from estoque_itens where id = any(${lista.map((m) => m.estoque_item_id)})`;
  const porId = new Map(itens.map((i) => [i.id, i]));
  return lista.flatMap((m) => {
    const it = porId.get(m.estoque_item_id);
    return it ? [{ ...m, nome: it.nome, unidade: it.unidade, estoque: it.quantidade, custo_unit: it.custo_unit }] : [];
  });
}
