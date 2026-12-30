import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";

// Pessoas (Helba, Eduardo…) e categorias.

// GET /api/fin/cadastros
export async function GET() {
  const negado = await exigirSessao();
  if (negado) return negado;
  try {
    const db = await banco();
    const pessoas = await db`select id, nome, ativo, tecnico, comissao_pct::float8 as comissao_pct, telefone from fin_pessoas order by nome`;
    const categorias = await db`select id, nome, tipo, ativo from fin_categorias order by tipo, nome`;
    return NextResponse.json({ pessoas, categorias });
  } catch (e) {
    return erroBanco(e);
  }
}

// POST /api/fin/cadastros  { entidade: "pessoa" | "categoria", nome, tipo? }
export async function POST(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const nome = String(b.nome ?? "").trim().slice(0, 80);
  if (!nome) return NextResponse.json({ erro: "Informe o nome." }, { status: 400 });
  try {
    const db = await banco();
    if (b.entidade === "pessoa") {
      const [p] = await db<{ id: number }[]>`insert into fin_pessoas (nome) values (${nome})
               on conflict (nome) do update set ativo = true returning id`;
      return NextResponse.json({ ok: true, id: p.id });
    } else if (b.entidade === "categoria") {
      const tipo = b.tipo === "receita" ? "receita" : "despesa";
      await db`insert into fin_categorias (nome, tipo) values (${nome}, ${tipo})
               on conflict (nome, tipo) do update set ativo = true`;
    } else {
      return NextResponse.json({ erro: "Cadastro inválido." }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}

// PATCH /api/fin/cadastros  { entidade, id, nome?, ativo? }
export async function PATCH(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const id = Number(b.id);
  if (!Number.isInteger(id)) return NextResponse.json({ erro: "Cadastro inválido." }, { status: 400 });
  const nome = typeof b.nome === "string" ? b.nome.trim().slice(0, 80) : null;
  const ativo = typeof b.ativo === "boolean" ? b.ativo : null;
  try {
    const db = await banco();
    const tabela = b.entidade === "pessoa" ? "fin_pessoas" : b.entidade === "categoria" ? "fin_categorias" : null;
    if (!tabela) return NextResponse.json({ erro: "Cadastro inválido." }, { status: 400 });
    if (nome) await db`update ${db(tabela)} set nome = ${nome} where id = ${id}`;
    if (ativo !== null) await db`update ${db(tabela)} set ativo = ${ativo} where id = ${id}`;
    // saiu da equipe: o mês atual ainda conta, os próximos não
    if (b.entidade === "pessoa" && ativo === false) {
      const proximo = db`(date_trunc('month', now() at time zone 'America/Araguaina') + interval '1 month')::date`;
      await db.begin(async (tx) => {
        await tx`delete from pessoa_remuneracao where pessoa_id = ${id} and desde >= ${proximo}`;
        await tx`insert into pessoa_remuneracao (pessoa_id, desde)
          select ${id}, ${proximo} where exists (select 1 from pessoa_remuneracao where pessoa_id = ${id})`;
      });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e && typeof e === "object" && "code" in e && e.code === "23505") {
      return NextResponse.json({ erro: "Já existe um cadastro com esse nome." }, { status: 409 });
    }
    return erroBanco(e);
  }
}
