import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { nomesTecnicos } from "@/lib/sistema/tecnicosServidor";

const reData = /^\d{4}-\d{2}-\d{2}$/;

// GET /api/sis/contratos/:id/relatorio?de=&ate= → dados do relatório de manutenção (o PDF é montado no navegador)
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const negado = await exigirSessao();
  if (negado) return negado;
  const id = Number((await ctx.params).id);
  const q = new URL(request.url).searchParams;
  const de = q.get("de") ?? "";
  const ate = q.get("ate") ?? "";
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erro: "Contrato inválido." }, { status: 400 });
  if (!reData.test(de) || !reData.test(ate) || de > ate) return NextResponse.json({ erro: "Confira o período." }, { status: 400 });
  try {
    const db = await banco();
    const [contrato] = await db`
      select k.id, k.cliente_id, k.nome, k.periodicidade_meses, k.responsavel_tecnico,
        to_char(k.inicio, 'YYYY-MM-DD') as inicio, to_char(k.fim, 'YYYY-MM-DD') as fim,
        to_char(k.proxima_visita, 'YYYY-MM-DD') as proxima_visita,
        c.nome as cliente_nome, c.documento, c.telefone, c.endereco, c.bairro, c.cidade
      from contratos k join clientes c on c.id = k.cliente_id where k.id = ${id}`;
    if (!contrato) return NextResponse.json({ erro: "Contrato não encontrado." }, { status: 404 });
    const visitas = await db`
      select o.id, o.tipo_servico, o.concluido_em, o.checklist, o.equipamento_ids, o.observacao_tecnico, o.recibo_assinado_por,
        ${nomesTecnicos(db)} as tecnicos
      from ordens o where o.contrato_id = ${id} and o.status = 'concluido'
        and (o.concluido_em at time zone 'America/Araguaina')::date between ${de}::date and ${ate}::date
      order by o.concluido_em`;
    // aparelhos ativos e os que foram atendidos no período, mesmo se saíram depois
    const atendidos = [...new Set(visitas.flatMap((v) => v.equipamento_ids as number[]))];
    const equipamentos = await db`
      select id, tipo, marca, modelo, btus, local, numero_serie, to_char(ultima_manutencao, 'YYYY-MM-DD') as ultima_manutencao
      from equipamentos where cliente_id = ${contrato.cliente_id} and (ativo or id = any(${atendidos})) order by local nulls last, id`;
    return NextResponse.json({ contrato, visitas, equipamentos });
  } catch (e) {
    return erroBanco(e);
  }
}
