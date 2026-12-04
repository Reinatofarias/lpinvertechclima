import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessaoCom } from "@/lib/sistema/api";
import { moverEtapa } from "@/lib/sistema/crmServidor";

type Ctx = { params: Promise<{ id: string }> };
const CONTATO = ["whatsapp", "ligacao", "visita"];

// POST /api/sis/crm/:id/atividade { tipo: whatsapp|ligacao|visita|nota, texto? }
export async function POST(request: Request, ctx: Ctx) {
  const r = await exigirSessaoCom();
  if ("negado" in r) return r.negado;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erro: "Lead inválido." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const tipo = typeof b.tipo === "string" && [...CONTATO, "nota"].includes(b.tipo) ? b.tipo : null;
  const texto = typeof b.texto === "string" ? b.texto.trim().slice(0, 1000) : "";
  if (!tipo) return NextResponse.json({ erro: "Tipo de registro inválido." }, { status: 400 });
  if (tipo === "nota" && !texto) return NextResponse.json({ erro: "Escreva a anotação." }, { status: 400 });
  const quem = { usuario: r.sessao.nome, pessoaId: r.sessao.pessoaId };
  try {
    const db = await banco();
    await db.begin(async (tx) => {
      await tx`insert into crm_atividades (cliente_id, tipo, texto, usuario, pessoa_id)
        values (${id}, ${tipo}, ${texto || null}, ${quem.usuario}, ${quem.pessoaId})`;
      if (CONTATO.includes(tipo)) {
        await tx`update clientes set ultimo_contato_em = now(), primeiro_contato_em = coalesce(primeiro_contato_em, now()),
          responsavel_id = coalesce(responsavel_id, ${quem.pessoaId}), atualizado_em = now() where id = ${id}`;
        // primeiro contato tira o lead de "Novos"
        const [c] = await tx<{ etapa: string | null }[]>`select etapa from clientes where id = ${id}`;
        if (c?.etapa === "novo") await moverEtapa(tx, id, "contato", quem, null, "Primeiro contato feito");
      }
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
