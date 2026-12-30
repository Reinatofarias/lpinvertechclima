import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { refazerComissoes } from "@/lib/sistema/tecnicosServidor";

// GET /api/sis/equipe → equipe com cargo e pagamento (só administrador)
export async function GET() {
  const negado = await exigirSessao();
  if (negado) return negado;
  try {
    const db = await banco();
    // a faixa que vale agora; se só houver uma futura, mostra ela
    const equipe = await db`
      select p.id, p.nome, p.ativo, p.tecnico, p.comissao_pct::float8 as comissao_pct, p.cargo, p.gastos_retirada,
        coalesce(r.salario, 0)::float8 as salario, coalesce(r.comissao_geral_pct, 0)::float8 as comissao_geral_pct,
        to_char(r.desde, 'YYYY-MM') as desde
      from fin_pessoas p left join lateral (
        select * from pessoa_remuneracao x where x.pessoa_id = p.id order by (x.desde <= (now() at time zone 'America/Araguaina')::date) desc,
          case when x.desde <= (now() at time zone 'America/Araguaina')::date then x.desde end desc, x.desde limit 1
      ) r on true
      order by p.ativo desc, p.nome`;
    return NextResponse.json({ equipe });
  } catch (e) {
    return erroBanco(e);
  }
}

// PATCH /api/sis/equipe { id, tecnico?, comissao_pct?, refazer?, telefone?, cargo?, gastos_retirada?, remuneracao?: { salario, comissao_geral_pct, desde: AAAA-MM } }
// refazer: aplica o novo % também aos serviços já concluídos dessa pessoa
// (nome e ativo continuam em /api/fin/cadastros)
export async function PATCH(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const id = Number(b.id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erro: "Pessoa inválida." }, { status: 400 });
  const rem = b.remuneracao as { salario?: unknown; comissao_geral_pct?: unknown; desde?: unknown } | undefined;
  const salario = Math.round(Number(rem?.salario ?? 0) * 100) / 100;
  const geral = Math.round(Number(rem?.comissao_geral_pct ?? 0) * 100) / 100;
  if (rem) {
    if (!(salario >= 0 && salario < 1e8)) return NextResponse.json({ erro: "Salário inválido." }, { status: 400 });
    if (!(geral >= 0 && geral <= 100)) return NextResponse.json({ erro: "A comissão vai de 0 a 100%." }, { status: 400 });
    if (typeof rem.desde !== "string" || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(rem.desde)) {
      return NextResponse.json({ erro: "Escolha a partir de que mês vale." }, { status: 400 });
    }
  }
  try {
    const db = await banco();
    if (rem) {
      const desde = `${rem.desde}-01`;
      await db.begin(async (tx) => {
        // o que está sendo salvo passa a valer desse mês em diante
        await tx`delete from pessoa_remuneracao where pessoa_id = ${id} and desde >= ${desde}::date`;
        await tx`insert into pessoa_remuneracao (pessoa_id, desde, salario, comissao_geral_pct) values (${id}, ${desde}::date, ${salario}, ${geral})`;
      });
    }
    if (typeof b.gastos_retirada === "boolean") await db`update fin_pessoas set gastos_retirada = ${b.gastos_retirada} where id = ${id}`;
    if (typeof b.cargo === "string") await db`update fin_pessoas set cargo = ${b.cargo.trim().slice(0, 60) || null} where id = ${id}`;
    if (typeof b.tecnico === "boolean") await db`update fin_pessoas set tecnico = ${b.tecnico} where id = ${id}`;
    if (b.comissao_pct !== undefined) {
      const pct = Math.min(Math.max(Number(String(b.comissao_pct).replace(",", ".")) || 0, 0), 100);
      await db.begin(async (tx) => {
        await tx`update fin_pessoas set comissao_pct = ${pct} where id = ${id}`;
        if (b.refazer === true) await refazerComissoes(tx, id);
      });
    }
    if (typeof b.telefone === "string") await db`update fin_pessoas set telefone = ${b.telefone.slice(0, 30) || null} where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
