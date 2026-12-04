import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessaoCom } from "@/lib/sistema/api";
import { ehEtapa, MOTIVOS_PERDA } from "@/lib/sistema/crm";
import { moverEtapa } from "@/lib/sistema/crmServidor";

type Ctx = { params: Promise<{ id: string }> };
const idDe = async (ctx: Ctx) => {
  const n = Number((await ctx.params).id);
  return Number.isInteger(n) && n > 0 ? n : null;
};

// GET /api/sis/crm/:id → lead com histórico
export async function GET(_r: Request, ctx: Ctx) {
  const r = await exigirSessaoCom();
  if ("negado" in r) return r.negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Lead inválido." }, { status: 400 });
  try {
    const db = await banco();
    const [lead] = await db`
      select c.*, p.nome as responsavel from clientes c left join fin_pessoas p on p.id = c.responsavel_id where c.id = ${id}`;
    if (!lead) return NextResponse.json({ erro: "Lead não encontrado." }, { status: 404 });
    const atividades = await db`
      select id, tipo, texto, de_etapa, para_etapa, usuario, criado_em from crm_atividades
      where cliente_id = ${id} order by criado_em desc limit 100`;
    const ordens = await db`
      select id, tipo_servico, status, valor_total::float8 as valor_total, criado_em from ordens
      where cliente_id = ${id} order by criado_em desc limit 5`;
    return NextResponse.json({ lead, atividades, ordens });
  } catch (e) {
    return erroBanco(e);
  }
}

// PATCH /api/sis/crm/:id { etapa?, motivo?, responsavel_id?, proximo_contato? }
export async function PATCH(request: Request, ctx: Ctx) {
  const r = await exigirSessaoCom();
  if ("negado" in r) return r.negado;
  const id = await idDe(ctx);
  if (!id) return NextResponse.json({ erro: "Lead inválido." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const quem = { usuario: r.sessao.nome, pessoaId: r.sessao.pessoaId };
  try {
    const db = await banco();
    if (b.etapa !== undefined) {
      if (!ehEtapa(b.etapa)) return NextResponse.json({ erro: "Etapa inválida." }, { status: 400 });
      let motivo: string | null = null;
      if (b.etapa === "desqualificado") {
        const m = typeof b.motivo === "string" ? b.motivo.trim().slice(0, 200) : "";
        if (!m) return NextResponse.json({ erro: "Diga por que o lead foi desqualificado." }, { status: 400 });
        motivo = MOTIVOS_PERDA.includes(m) || m.length > 2 ? m : null;
      }
      await db.begin(async (tx) => {
        await moverEtapa(tx, id, b.etapa as never, quem, motivo);
        // quem moveu o lead e ele não tinha responsável: fica com ele
        if (r.sessao.pessoaId) await tx`update clientes set responsavel_id = coalesce(responsavel_id, ${r.sessao.pessoaId}) where id = ${id}`;
      });
    }
    if ("responsavel_id" in b) {
      const resp = Number(b.responsavel_id) || null;
      const [p] = resp ? await db<{ nome: string }[]>`select nome from fin_pessoas where id = ${resp}` : [{ nome: "ninguém" }];
      await db`update clientes set responsavel_id = ${resp}, atualizado_em = now() where id = ${id}`;
      await db`insert into crm_atividades (cliente_id, tipo, texto, usuario, pessoa_id)
        values (${id}, 'sistema', ${`Responsável: ${p?.nome ?? "—"}`}, ${quem.usuario}, ${quem.pessoaId})`;
    }
    if ("proximo_contato" in b) {
      const d = typeof b.proximo_contato === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.proximo_contato) ? b.proximo_contato : null;
      await db`update clientes set proximo_contato = ${d}::date, atualizado_em = now() where id = ${id}`;
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
