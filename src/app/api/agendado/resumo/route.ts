import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { enviarAviso } from "@/lib/sistema/push";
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
    // não manda duas vezes no mesmo dia (a Vercel pode repetir uma execução)
    const [{ ja }] = await db<{ ja: boolean }[]>`
      select exists(select 1 from sis_config where chave = 'resumo_enviado_em'
        and valor = to_char(now() at time zone 'America/Araguaina', 'YYYY-MM-DD')) as ja`;
    if (ja) return NextResponse.json({ ok: true, repetido: true });
    const aviso = await montarResumo(db);
    const enviados = aviso ? await enviarAviso(db, aviso) : 0;
    await db`insert into sis_config (chave, valor) values ('resumo_enviado_em', to_char(now() at time zone 'America/Araguaina', 'YYYY-MM-DD'))
      on conflict (chave) do update set valor = excluded.valor`;
    return NextResponse.json({ ok: true, enviados, vazio: !aviso });
  } catch (e) {
    console.error("[resumo diario]", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
