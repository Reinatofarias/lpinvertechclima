import { NextResponse, after } from "next/server";
import { banco } from "@/lib/sistema/db";
import { avancarAte } from "@/lib/sistema/crmServidor";
import { assinarRecibo, carregarOrdem, paraPublica } from "@/lib/sistema/ordensServidor";
import { copiaECola, normalizarChave } from "@/lib/sistema/pix";
import { MARCA } from "@/lib/sistema/marca";
import { enviarAviso } from "@/lib/sistema/push";
import { sessaoAtual } from "@/lib/sistema/api";
import { avisarAtendimento } from "@/lib/sistema/followupServidor";
import { sincronizarEstoque } from "@/lib/sistema/estoqueOrdem";

// Link público do cliente: /os/:token
// Sem login. O token tem 24 caracteres aleatórios; só mostra aquele serviço.

type Ctx = { params: Promise<{ token: string }> };
const tokenValido = (t: string) => /^[A-Za-z0-9_-]{20,40}$/.test(t);

export async function GET(_r: Request, ctx: Ctx) {
  const { token } = await ctx.params;
  if (!tokenValido(token)) return NextResponse.json({ erro: "Link inválido." }, { status: 404 });
  try {
    const db = await banco();
    const o = await carregarOrdem(db, { token });
    if (!o || o.status === "cancelado") return NextResponse.json({ erro: "Link inválido ou expirado." }, { status: 404 });
    // primeira vez que o cliente abre o orçamento (a equipe logada não conta): boa hora para falar com ele
    if (o.status === "orcamento" && !o.visto_em && !(await sessaoAtual())) {
      const [v] = await db`update ordens set visto_em = now() where id = ${o.id} and visto_em is null returning id`;
      if (v) {
        after(() =>
          avisarAtendimento(db, {
            titulo: "Cliente abriu o orçamento",
            corpo: `${o.cliente_nome} está vendo o orçamento de ${o.tipo_servico}. Boa hora para tirar dúvidas.`,
            url: `/sistema/os/${o.id}`,
            tag: `os-${o.id}`,
          }).catch(() => 0),
        );
      }
    }
    // aprovado e com valor em aberto: mostra o Pix, se a chave estiver cadastrada
    let pix = null;
    if (!o.pago && o.valor_total > 0 && o.status !== "orcamento") {
      const cfg = Object.fromEntries(
        (await db<{ chave: string; valor: string }[]>`select chave, valor from sis_config where chave in ('chave_pix','pix_tipo','pix_nome')`).map((c) => [c.chave, c.valor]),
      );
      const chave = normalizarChave(cfg.pix_tipo ?? "", cfg.chave_pix ?? "");
      const nome = cfg.pix_nome || MARCA.nome;
      if (chave) pix = { chave, nome, copia: copiaECola({ chave, nome, valor: o.valor_total, txid: `OS${o.id}` }) };
    }
    // só os horários: sem localização nem quem registrou
    const [horas] = await db`
      select max(criado_em) filter (where tipo = 'a_caminho' and criado_em > now() - interval '12 hours') as a_caminho_em,
        max(criado_em) filter (where tipo = 'chegou') as chegou_em
      from ordem_checkins where ordem_id = ${o.id}`;
    return NextResponse.json({ ordem: { ...paraPublica(o), ...horas, pix } }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[os publica]", e);
    return NextResponse.json({ erro: "Não foi possível abrir agora. Tente de novo." }, { status: 500 });
  }
}

// POST { acao: "aprovar", nome } | { acao: "assinar", nome, assinatura }
export async function POST(request: Request, ctx: Ctx) {
  const { token } = await ctx.params;
  if (!tokenValido(token)) return NextResponse.json({ erro: "Link inválido." }, { status: 404 });
  let b: Record<string, unknown> = {};
  try {
    const raw = await request.text();
    if (raw.length > 450_000) return NextResponse.json({ erro: "Assinatura grande demais." }, { status: 413 });
    b = JSON.parse(raw);
  } catch {
    return NextResponse.json({ erro: "Pedido inválido." }, { status: 400 });
  }
  const nome = typeof b.nome === "string" ? b.nome.trim().slice(0, 120) : "";
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  try {
    const db = await banco();
    const [o] = await db<{ id: number; status: string; cliente_id: number; cliente: string; tipo: string; valor: number }[]>`
      select o.id, o.status, o.cliente_id, c.nome as cliente, o.tipo_servico as tipo, o.valor_total::float8 as valor
      from ordens o join clientes c on c.id = o.cliente_id where o.token_publico = ${token}`;
    if (!o || o.status === "cancelado") return NextResponse.json({ erro: "Link inválido ou expirado." }, { status: 404 });

    if (b.acao === "aprovar") {
      if (nome.length < 2) return NextResponse.json({ erro: "Escreva o seu nome." }, { status: 400 });
      if (o.status !== "orcamento") return NextResponse.json({ ok: true }); // já aprovado
      // aprovação + baixa dos materiais no estoque, juntas
      const avisos = await db.begin(async (tx) => {
        await tx`update ordens set status = case when agendado_para is null then 'aprovado' else 'agendado' end,
          aprovado_em = now(), aprovado_por_nome = ${nome}, atualizado_em = now()
          where id = ${o.id} and status = 'orcamento'`;
        return sincronizarEstoque(tx, o.id);
      });
      await avancarAte(db, o.cliente_id, "ganho", `Orçamento aprovado pelo cliente (${nome})`);
      after(() =>
        enviarAviso(db, {
          titulo: "Orçamento aprovado pelo cliente",
          corpo: `${o.cliente} aprovou ${o.tipo} (${o.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}). Hora de agendar!`,
          url: `/sistema/os/${o.id}`,
          tag: `os-${o.id}`,
        }).catch(() => 0),
      );
      if (avisos.length) {
        after(() =>
          enviarAviso(db, {
            titulo: "Estoque insuficiente",
            corpo: `OS #${o.id}: ${avisos.join("; ")}`.slice(0, 300),
            url: "/sistema/estoque",
            tag: `estoque-${o.id}`,
          }).catch(() => 0),
        );
      }
      return NextResponse.json({ ok: true });
    }
    if (b.acao === "assinar") {
      const msg = await assinarRecibo(db, o.id, nome, b.assinatura, ip);
      if (msg) return NextResponse.json({ erro: msg }, { status: 400 });
      after(() =>
        enviarAviso(db, {
          titulo: "Recibo assinado",
          corpo: `${nome} assinou o recibo de ${o.tipo}.`,
          url: `/sistema/os/${o.id}`,
          tag: `os-${o.id}`,
        }).catch(() => 0),
      );
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ erro: "Ação inválida." }, { status: 400 });
  } catch (e) {
    console.error("[os publica]", e);
    return NextResponse.json({ erro: "Não foi possível salvar agora. Tente de novo." }, { status: 500 });
  }
}
