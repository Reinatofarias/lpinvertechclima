import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { enviarAviso, type Destino } from "@/lib/sistema/push";
import { lancarMensalidades } from "@/lib/sistema/contratosServidor";
import { montarResumo } from "@/lib/sistema/resumo";

// Resumo da manhã, chamado pelo agendamento da Vercel (vercel.json → schedules).
// Protegido pelo CRON_SECRET: a Vercel envia "Authorization: Bearer <CRON_SECRET>".
export async function GET(request: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || request.headers.get("authorization") !== `Bearer ${segredo}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  try {
    const db = await banco();
    // mensalidades dos contratos: cada uma é lançada uma vez só no mês
    let mensalidades = 0;
    try {
      const [{ mes }] = await db<{ mes: string }[]>`select to_char(now() at time zone 'America/Araguaina', 'YYYY-MM') as mes`;
      mensalidades = await db.begin((tx) => lancarMensalidades(tx, mes, null, true));
    } catch (e) {
      console.error("[mensalidades]", e);
    }
    // não manda duas vezes no mesmo dia (a Vercel pode repetir uma execução)
    const [{ ja }] = await db<{ ja: boolean }[]>`
      select exists(select 1 from sis_config where chave = 'resumo_enviado_em'
        and valor = to_char(now() at time zone 'America/Araguaina', 'YYYY-MM-DD')) as ja`;
    if (ja) return NextResponse.json({ ok: true, repetido: true });
    // valores do financeiro só para administradores; cada técnico recebe os serviços dele
    const tecnicos = await db<{ pessoa_id: number }[]>`
      select distinct u.pessoa_id from push_inscricoes s join usuarios u on u.id = s.usuario_id
      where u.ativo and u.papel = 'tecnico' and u.pessoa_id is not null`;
    const grupos: Array<{ para: Destino; quem: Parameters<typeof montarResumo>[1] }> = [
      { para: { perfil: "admin" }, quem: { financeiro: true } },
      { para: { perfil: "desconhecido" }, quem: { financeiro: false } },
      ...tecnicos.map((t) => ({
        para: { perfil: "tecnico" as const, pessoas: [t.pessoa_id] },
        quem: { financeiro: false, tecnicoId: t.pessoa_id },
      })),
    ];
    let enviados = 0;
    for (const g of grupos) {
      const aviso = await montarResumo(db, g.quem);
      if (aviso) enviados += await enviarAviso(db, aviso, g.para);
    }
    await db`insert into sis_config (chave, valor) values ('resumo_enviado_em', to_char(now() at time zone 'America/Araguaina', 'YYYY-MM-DD'))
      on conflict (chave) do update set valor = excluded.valor`;
    return NextResponse.json({ ok: true, enviados, mensalidades });
  } catch (e) {
    console.error("[resumo diario]", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
