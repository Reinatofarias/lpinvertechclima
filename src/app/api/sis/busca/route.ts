import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { soDigitos } from "@/lib/sistema/clientes";

// GET /api/sis/busca?q= → busca geral (Ctrl/⌘ K): clientes e serviços
export async function GET(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ clientes: [], ordens: [] });
  const dig = soDigitos(q);
  const like = `%${q}%`;
  try {
    const db = await banco();
    const clientes = await db`
      select id, nome, telefone, bairro, status from clientes
      where nome ilike ${like} or bairro ilike ${like} ${dig.length >= 4 ? db`or telefone_digitos like ${"%" + dig + "%"}` : db``}
      order by (status = 'perdido'), criado_em desc limit 8`;
    const num = /^\d{1,6}$/.test(q) ? Number(q) : null;
    const ordens = await db`
      select o.id, o.tipo_servico, o.status, o.valor_total::float8 as valor_total, c.nome as cliente
      from ordens o join clientes c on c.id = o.cliente_id
      where ${num !== null ? db`o.id = ${num} or` : db``} c.nome ilike ${like} or o.tipo_servico ilike ${like}
      order by o.criado_em desc limit 6`;
    return NextResponse.json({ clientes, ordens });
  } catch (e) {
    return erroBanco(e);
  }
}
