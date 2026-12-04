import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { soDigitos } from "@/lib/sistema/clientes";
import { validarCliente } from "./validar";

// GET /api/sis/clientes?busca=&status=lead|cliente|perdido|todos
export async function GET(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const q = new URL(request.url).searchParams;
  const busca = (q.get("busca") ?? "").trim();
  const dig = soDigitos(busca);
  const status = q.get("status");
  try {
    const db = await banco();
    const clientes = await db`
      select c.id, c.nome, c.telefone, c.email, c.documento, c.tipo, c.endereco, c.bairro, c.cidade,
        c.referencia, c.observacao, c.status, c.origem, c.origem_detalhe, c.criado_em,
        (select count(*)::int from equipamentos e where e.cliente_id = c.id and e.ativo) as qtd_equipamentos,
        (select to_char(max(o.concluido_em at time zone 'America/Araguaina'), 'YYYY-MM-DD') from ordens o
          where o.cliente_id = c.id and o.status = 'concluido') as ultimo_servico,
        (select coalesce(sum(o.valor_total), 0)::float8 from ordens o
          where o.cliente_id = c.id and o.status = 'concluido') as total_gasto
      from clientes c
      where true
      ${status === "lead" || status === "cliente" || status === "perdido" ? db`and c.status = ${status}` : db``}
      ${
        busca
          ? db`and (c.nome ilike ${"%" + busca + "%"} or c.bairro ilike ${"%" + busca + "%"}
              or c.endereco ilike ${"%" + busca + "%"}
              ${dig.length >= 4 ? db`or c.telefone_digitos like ${"%" + dig + "%"}` : db``})`
          : db``
      }
      order by c.criado_em desc
      limit 500`;
    return NextResponse.json({ clientes });
  } catch (e) {
    return erroBanco(e);
  }
}

// POST /api/sis/clientes → novo cliente (avisa se o telefone já existe)
export async function POST(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const r = validarCliente(b);
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 });
  const v = r.v;
  try {
    const db = await banco();
    if (v.telefone_digitos && v.telefone_digitos.length >= 10 && b.forcar !== true) {
      const [existe] = await db<{ id: number; nome: string }[]>`
        select id, nome from clientes where telefone_digitos = ${v.telefone_digitos} limit 1`;
      if (existe) {
        return NextResponse.json(
          { erro: `Esse telefone já é do cliente ${existe.nome}.`, existente: existe.id },
          { status: 409 },
        );
      }
    }
    const [row] = await db<{ id: number }[]>`
      insert into clientes (nome, telefone, telefone_digitos, email, documento, tipo, endereco, bairro, cidade,
        referencia, observacao, status, origem, etapa, etapa_em)
      values (${v.nome}, ${v.telefone}, ${v.telefone_digitos}, ${v.email}, ${v.documento}, ${v.tipo}, ${v.endereco},
        ${v.bairro}, ${v.cidade}, ${v.referencia}, ${v.observacao}, ${v.status}, ${v.origem},
        ${v.status === "lead" ? "novo" : v.status === "perdido" ? "desqualificado" : null}, ${v.status === "cliente" ? null : new Date()})
      returning id`;
    return NextResponse.json({ ok: true, id: row.id });
  } catch (e) {
    return erroBanco(e);
  }
}
