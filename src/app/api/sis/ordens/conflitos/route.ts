import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";

// GET /api/sis/ordens/conflitos?quando=ISO&tecnicos=1,2&ignorar=ID
// Serviços dos mesmos técnicos a menos de 2 horas do horário escolhido. Só avisa, não impede.
export async function GET(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const q = new URL(request.url).searchParams;
  const quando = new Date(q.get("quando") ?? "");
  const tecnicos = (q.get("tecnicos") ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 10);
  if (isNaN(quando.getTime()) || !tecnicos.length) return NextResponse.json({ conflitos: [] });
  const iso = quando.toISOString();
  try {
    const db = await banco();
    const conflitos = await db`
      select o.id, o.tipo_servico, o.agendado_para, c.nome as cliente, string_agg(p.nome, ' e ' order by p.nome) as tecnicos
      from ordens o join clientes c on c.id = o.cliente_id
      join ordem_tecnicos t on t.ordem_id = o.id and t.pessoa_id = any(${tecnicos})
      join fin_pessoas p on p.id = t.pessoa_id
      where o.status in ('aprovado','agendado','em_andamento') and o.id <> ${Number(q.get("ignorar")) || 0}
        and o.agendado_para > ${iso}::timestamptz - interval '2 hours' and o.agendado_para < ${iso}::timestamptz + interval '2 hours'
      group by o.id, c.nome order by o.agendado_para limit 5`;
    return NextResponse.json({ conflitos });
  } catch (e) {
    return erroBanco(e);
  }
}
