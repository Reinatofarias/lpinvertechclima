import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { validarEquipamento } from "../../validar";

type Ctx = { params: Promise<{ id: string }> };

// POST /api/sis/clientes/:id/equipamentos → novo equipamento
export async function POST(request: Request, ctx: Ctx) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erro: "Cliente inválido." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const v = validarEquipamento(b).v;
  const qtd = Math.min(Math.max(Number(b.quantidade) || 1, 1), 30);
  try {
    const db = await banco();
    // o aparelho automático (criado por um serviço concluído) dá lugar ao de verdade, que herda a data da limpeza
    const [auto] = await db<{ ultima: string | null; instalado: string | null }[]>`
      select to_char(ultima_manutencao, 'YYYY-MM-DD') as ultima, to_char(instalado_em, 'YYYY-MM-DD') as instalado
      from equipamentos where cliente_id = ${id} and automatico and ativo limit 1`;
    if (auto && !v.ultima_manutencao && !v.instalado_em) {
      v.ultima_manutencao = auto.ultima;
      v.instalado_em = auto.instalado;
    }
    const ids: number[] = [];
    for (let i = 0; i < qtd; i++) {
      const [row] = await db<{ id: number }[]>`
        insert into equipamentos (cliente_id, tipo, marca, modelo, btus, local, numero_serie, instalado_em,
          ultima_manutencao, intervalo_meses, observacao)
        values (${id}, ${v.tipo}, ${v.marca}, ${v.modelo}, ${v.btus}, ${v.local}, ${v.numero_serie},
          ${v.instalado_em}::date, ${v.ultima_manutencao}::date, ${v.intervalo_meses}, ${v.observacao})
        returning id`;
      ids.push(row.id);
    }
    await db`delete from equipamentos where cliente_id = ${id} and automatico`;
    return NextResponse.json({ ok: true, ids });
  } catch (e) {
    return erroBanco(e);
  }
}
