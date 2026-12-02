import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { validarCaixinha } from "./validar";

const reData = /^\d{4}-\d{2}-\d{2}$/;

// GET /api/fin/caixinhas?de=AAAA-MM-DD&ate=AAAA-MM-DD&arquivadas=1
// Devolve cada caixinha com o saldo de hoje, o saldo no fim do período e o que entrou/saiu/rendeu no período.
export async function GET(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const q = new URL(request.url).searchParams;
  const hoje = new Date().toISOString().slice(0, 10);
  const de = reData.test(q.get("de") ?? "") ? q.get("de")! : "1900-01-01";
  const ate = reData.test(q.get("ate") ?? "") ? q.get("ate")! : hoje;
  const arquivadas = q.get("arquivadas") === "1";
  try {
    const db = await banco();
    const caixinhas = await db`
      select c.id, c.nome, c.emoji, c.meta::float8 as meta, to_char(c.prazo, 'YYYY-MM-DD') as prazo,
        c.centro, c.pessoa_id, p.nome as pessoa_nome, c.arquivada,
        coalesce(sum(case when m.tipo = 'resgatar' then -m.valor else m.valor end), 0)::float8 as saldo,
        coalesce(sum(case when m.data <= ${ate}::date then
          case when m.tipo = 'resgatar' then -m.valor else m.valor end end), 0)::float8 as saldo_ate,
        coalesce(sum(m.valor) filter (where m.tipo = 'guardar' and m.data between ${de}::date and ${ate}::date), 0)::float8 as guardou,
        coalesce(sum(m.valor) filter (where m.tipo = 'resgatar' and m.data between ${de}::date and ${ate}::date), 0)::float8 as resgatou,
        coalesce(sum(m.valor) filter (where m.tipo = 'rendimento' and m.data between ${de}::date and ${ate}::date), 0)::float8 as rendeu
      from fin_caixinhas c
      left join fin_pessoas p on p.id = c.pessoa_id
      left join fin_caixinha_mov m on m.caixinha_id = c.id
      where ${arquivadas ? db`true` : db`c.arquivada = false`}
      group by c.id, p.nome
      order by c.arquivada, c.criado_em
    `;
    return NextResponse.json({ caixinhas });
  } catch (e) {
    return erroBanco(e);
  }
}

// POST /api/fin/caixinhas → nova caixinha
export async function POST(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {}
  const r = validarCaixinha(body);
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 });
  const v = r.v;
  try {
    const db = await banco();
    const [row] = await db<{ id: number }[]>`
      insert into fin_caixinhas (nome, emoji, meta, prazo, centro, pessoa_id)
      values (${v.nome}, ${v.emoji}, ${v.meta}, ${v.prazo}::date, ${v.centro}, ${v.pessoa_id})
      returning id`;
    return NextResponse.json({ ok: true, id: row.id });
  } catch (e) {
    return erroBanco(e);
  }
}
