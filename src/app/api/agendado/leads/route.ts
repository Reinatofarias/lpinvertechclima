import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { enviarAviso } from "@/lib/sistema/push";
import { avisarFollowups } from "@/lib/sistema/followupServidor";

// Follow-up de orçamento do dia (manhã e tarde) e lead sem contato há mais de 1 hora: avisa a equipe uma vez. Chamado a cada 30 min no horário comercial
// (vercel.json → schedules). Protegido pelo CRON_SECRET, como o resumo diário.
export async function GET(request: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || request.headers.get("authorization") !== `Bearer ${segredo}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  try {
    const db = await banco();
    const followups = await avisarFollowups(db).catch((e) => {
      console.error("[followup]", e);
      return 0;
    });
    // marca e lê de uma vez: duas execuções juntas não avisam em dobro
    const leads = await db<{ id: number; nome: string }[]>`
      update clientes set cobrado_em = now()
      where etapa = 'novo' and cobrado_em is null and primeiro_contato_em is null
        and coalesce(ciclo_em, criado_em) < now() - interval '1 hour'
        and coalesce(ciclo_em, criado_em) > now() - interval '3 days'
      returning id, nome`;
    if (!leads.length) return NextResponse.json({ ok: true, leads: 0, followups });
    const nomes = leads.slice(0, 3).map((l) => l.nome.split(" ")[0]).join(", ");
    const enviados = await enviarAviso(db, {
      titulo: leads.length === 1 ? "Lead esperando contato" : `${leads.length} leads esperando contato`,
      corpo: `${nomes}${leads.length > 3 ? ` e mais ${leads.length - 3}` : ""}: mais de 1 hora sem ninguém falar. Registre o contato no funil.`,
      url: "/sistema/crm",
      tag: "leads-parados",
    });
    return NextResponse.json({ ok: true, leads: leads.length, enviados, followups });
  } catch (e) {
    console.error("[leads parados]", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
