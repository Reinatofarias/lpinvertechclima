import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { validarCliente } from "../validar";

type Ctx = { params: Promise<{ id: string }> };
async function idDe(ctx: Ctx) {
  const n = Number((await ctx.params).id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// GET /api/sis/clientes/:id → cliente, equipamentos, serviços, contratos e contatos pelo site
export async function GET(_r: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Cliente inválido." }, { status: 400 });
  try {
    const db = await banco();
    const [cliente] = await db`
      select id, nome, telefone, email, documento, tipo, endereco, bairro, cidade, referencia, observacao,
        status, origem, origem_detalhe, criado_em
      from clientes where id = ${id}`;
    if (!cliente) return NextResponse.json({ erro: "Cliente não encontrado." }, { status: 404 });
    const equipamentos = await db`
      select id, cliente_id, tipo, marca, modelo, btus, local, numero_serie,
        to_char(instalado_em, 'YYYY-MM-DD') as instalado_em,
        to_char(ultima_manutencao, 'YYYY-MM-DD') as ultima_manutencao,
        intervalo_meses, to_char(lembrete_enviado_em, 'YYYY-MM-DD') as lembrete_enviado_em, observacao, ativo
      from equipamentos where cliente_id = ${id} order by ativo desc, id`;
    const ordens = await db`
      select o.id, o.tipo_servico, o.status, o.valor_total::float8 as valor_total, o.agendado_para, o.concluido_em,
        to_char(o.garantia_ate, 'YYYY-MM-DD') as garantia_ate, o.recibo_assinado_em, p.nome as tecnico_nome
      from ordens o left join fin_pessoas p on p.id = o.tecnico_id
      where o.cliente_id = ${id} order by o.criado_em desc limit 200`;
    const contratos = await db`
      select id, nome, valor_mensal::float8 as valor_mensal, ativo from contratos where cliente_id = ${id} order by id`;
    const contatos = await db`
      select id, pagina, origem, campanha, utm_source, utm_campaign, utm_term, gclid, criado_em
      from leads_site where cliente_id = ${id} order by criado_em desc limit 50`;
    return NextResponse.json({ cliente, equipamentos, ordens, contratos, contatos });
  } catch (e) {
    return erroBanco(e);
  }
}

// PUT /api/sis/clientes/:id → editar
export async function PUT(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Cliente inválido." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const r = validarCliente(b);
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 });
  const v = r.v;
  try {
    const db = await banco();
    await db`
      update clientes set nome = ${v.nome}, telefone = ${v.telefone}, telefone_digitos = ${v.telefone_digitos},
        email = ${v.email}, documento = ${v.documento}, tipo = ${v.tipo}, endereco = ${v.endereco}, bairro = ${v.bairro},
        cidade = ${v.cidade}, referencia = ${v.referencia}, observacao = ${v.observacao}, status = ${v.status},
        origem = coalesce(${v.origem}, origem), atualizado_em = now()
      where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}

// DELETE /api/sis/clientes/:id → só se não tiver serviço nem contrato
export async function DELETE(_r: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Cliente inválido." }, { status: 400 });
  try {
    const db = await banco();
    const [{ n }] = await db<{ n: number }[]>`
      select ((select count(*) from ordens where cliente_id = ${id}) + (select count(*) from contratos where cliente_id = ${id}))::int as n`;
    if (n > 0) {
      return NextResponse.json(
        { erro: "Esse cliente tem serviços ou contratos. Marque como 'perdido' em vez de excluir." },
        { status: 409 },
      );
    }
    await db`delete from clientes where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
