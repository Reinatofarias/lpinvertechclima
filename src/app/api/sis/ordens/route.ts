import { NextResponse, after } from "next/server";
import { banco } from "@/lib/sistema/db";
import { avancarAte } from "@/lib/sistema/crmServidor";
import { erroBanco, exigirSessaoCom } from "@/lib/sistema/api";
import { avisarTecnicos } from "@/lib/sistema/avisosTecnico";
import { salvarTecnicos } from "@/lib/sistema/tecnicosServidor";
import { listarOrdens, novoToken, semDinheiroInterno, validarOrdem } from "@/lib/sistema/ordensServidor";
import { sincronizarEstoque } from "@/lib/sistema/estoqueOrdem";

// GET /api/sis/ordens?status=&de=ISO&ate=ISO&tecnico=&cliente=&semData=1
export async function GET(request: Request) {
  const s = await exigirSessaoCom();
  if ("negado" in s) return s.negado;
  const q = new URL(request.url).searchParams;
  const iso = (x: string | null) => (x && !isNaN(new Date(x).getTime()) ? new Date(x).toISOString() : null);
  const status = q.get("status");
  const validos = ["abertas", "orcamento", "aprovado", "agendado", "em_andamento", "concluido", "cancelado"];
  try {
    const db = await banco();
    const ordens = await listarOrdens(db, {
      status: status && validos.includes(status) ? status : null,
      de: iso(q.get("de")),
      ate: iso(q.get("ate")),
      tecnico: Number(q.get("tecnico")) || null,
      cliente: Number(q.get("cliente")) || null,
      semData: q.get("semData") === "1",
    });
    return NextResponse.json({ ordens: s.sessao.papel === "admin" ? ordens : ordens.map(semDinheiroInterno) });
  } catch (e) {
    return erroBanco(e);
  }
}

// POST /api/sis/ordens → novo orçamento / OS
export async function POST(request: Request) {
  const s = await exigirSessaoCom();
  if ("negado" in s) return s.negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const r = validarOrdem(b);
  if (!r.ok) return NextResponse.json({ erro: r.erro }, { status: 400 });
  const v = r.v;
  // "Já aprovado": entra como aprovado, ou agendado se tiver data
  const aprovado = b.aprovado === true;
  const status = aprovado ? (v.agendado_para ? "agendado" : "aprovado") : "orcamento";
  const criadoPor = Number(b.criado_por_id) || null;
  try {
    const db = await banco();
    const { row, avisos } = await db.begin(async (tx) => {
      const [row] = await tx<{ id: number; token_publico: string }[]>`
        insert into ordens (cliente_id, tipo_servico, descricao, status, agendado_para, equipamento_ids, itens,
          materiais, desconto, valor_total, validade_dias, garantia_dias, checklist, observacao_cliente, contrato_id, token_publico,
          aprovado_em, criado_por_id)
        values (${v.cliente_id}, ${v.tipo_servico}, ${v.descricao}, ${status}, ${v.agendado_para},
          ${v.equipamento_ids}, ${tx.json(v.itens as never)}, ${tx.json(v.materiais as never)}, ${v.desconto}, ${v.valor_total},
          ${v.validade_dias}, ${v.garantia_dias}, ${tx.json(v.checklist as never)}, ${v.observacao_cliente}, ${v.contrato_id},
          ${novoToken()}, ${aprovado ? tx`now()` : null}, ${criadoPor})
        returning id, token_publico`;
      if (v.tecnicos?.length) await salvarTecnicos(tx, row.id, v.tecnicos);
      // criado já aprovado: o estoque sai agora
      const avisos = await sincronizarEstoque(tx, row.id, { quem: criadoPor });
      return { row, avisos };
    });
    // CRM: lead com orçamento feito
    await avancarAte(db, v.cliente_id, aprovado ? "ganho" : "orcamento", aprovado ? "Serviço criado já aprovado" : "Orçamento criado");
    after(() =>
      avisarTecnicos(db, row.id, { novos: (v.tecnicos ?? []).map((t) => t.id), remarcado: false, autor: s.sessao.pessoaId }).catch(() => 0),
    );
    return NextResponse.json({ ok: true, id: row.id, token: row.token_publico, avisos });
  } catch (e) {
    return erroBanco(e);
  }
}
