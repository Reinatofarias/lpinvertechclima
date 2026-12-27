import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";

// GET /api/sis/lembretes?dias=30
// Aparelhos com manutenção vencida ou vencendo nos próximos N dias, agrupados por cliente,
// e os aparelhos que ainda não têm data de limpeza.
export async function GET(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const dias = Math.min(Math.max(Number(new URL(request.url).searchParams.get("dias")) || 30, 0), 365);
  try {
    const db = await banco();
    const linhas = await db<
      Array<{
        cliente_id: number;
        cliente_nome: string;
        telefone: string | null;
        bairro: string | null;
        status: string;
        tipo_cliente: string;
        equipamento_id: number;
        tipo: string;
        marca: string | null;
        btus: number | null;
        local: string | null;
        ultima: string | null;
        proxima: string;
        lembrete_enviado_em: string | null;
        instalacao: boolean;
      }>
    >`
      with hoje as (select (now() at time zone 'America/Araguaina')::date as d)
      select c.id as cliente_id, c.nome as cliente_nome, c.telefone, c.bairro, c.status, c.tipo as tipo_cliente,
        e.id as equipamento_id, e.tipo, e.marca, e.btus, e.local,
        to_char(coalesce(e.ultima_manutencao, e.instalado_em), 'YYYY-MM-DD') as ultima,
        to_char((coalesce(e.ultima_manutencao, e.instalado_em) + make_interval(months => e.intervalo_meses))::date, 'YYYY-MM-DD') as proxima,
        to_char(e.lembrete_enviado_em, 'YYYY-MM-DD') as lembrete_enviado_em,
        coalesce(e.ultima_manutencao = e.instalado_em, e.ultima_manutencao is null) as instalacao
      from equipamentos e join clientes c on c.id = e.cliente_id, hoje
      where e.ativo and c.status <> 'perdido'
        and coalesce(e.ultima_manutencao, e.instalado_em) is not null
        and (coalesce(e.ultima_manutencao, e.instalado_em) + make_interval(months => e.intervalo_meses))::date <= hoje.d + ${dias}::int
      order by proxima, c.nome`;
    const semData = await db`
      select c.id as cliente_id, c.nome as cliente_nome, c.telefone, count(*)::int as qtd
      from equipamentos e join clientes c on c.id = e.cliente_id
      where e.ativo and c.status <> 'perdido' and e.ultima_manutencao is null and e.instalado_em is null
      group by c.id order by c.nome limit 300`;
    // já entraram sozinhos, mas ainda não está na hora de lembrar
    const programados = await db`
      with hoje as (select (now() at time zone 'America/Araguaina')::date as d),
      p as (
        select e.cliente_id, min((coalesce(e.ultima_manutencao, e.instalado_em) + make_interval(months => e.intervalo_meses))::date) as proxima,
          max(coalesce(e.ultima_manutencao, e.instalado_em)) as ultima
        from equipamentos e where e.ativo and coalesce(e.ultima_manutencao, e.instalado_em) is not null group by e.cliente_id
      )
      select c.id as cliente_id, c.nome as cliente_nome, to_char(p.proxima, 'YYYY-MM-DD') as proxima, to_char(p.ultima, 'YYYY-MM-DD') as ultima
      from p join clientes c on c.id = p.cliente_id, hoje
      where c.status <> 'perdido' and p.proxima > hoje.d + ${dias}::int
      order by p.proxima, c.nome limit 500`;
    return NextResponse.json({ linhas, semData, programados });
  } catch (e) {
    return erroBanco(e);
  }
}
