import "server-only";
import type postgres from "postgres";
import type { Aviso } from "./push";
import { MARCA } from "./marca";

type Sql = ReturnType<typeof postgres>;

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/**
 * Resumo do dia para a notificação da manhã. Devolve null se não houver nada.
 * financeiro: só administradores recebem contas, valores e contratos.
 * tecnicoId: conta só os serviços desse técnico.
 */
export async function montarResumo(db: Sql, quem: { financeiro: boolean; tecnicoId?: number | null }): Promise<Aviso | null> {
  const dele = quem.tecnicoId
    ? db`and exists (select 1 from ordem_tecnicos t where t.ordem_id = o.id and t.pessoa_id = ${quem.tecnicoId})`
    : db``;
  const [r] = await db<
    {
      servicos: number;
      primeiro: string | null;
      lembrar: number;
      atrasados: number;
      sem_data: number;
      orc_aprovados: number;
      pagar_qtd: number;
      pagar_total: number;
      receber_qtd: number;
      receber_total: number;
      sem_assinatura: number;
      sem_contato: number;
      retornos: number;
      confirmar: number;
      visitas: number;
      contratos_fim: number;
    }[]
  >`
    with hoje as (select (now() at time zone 'America/Araguaina')::date as d),
    lemb as (
      select e.cliente_id,
        min((coalesce(e.ultima_manutencao, e.instalado_em) + make_interval(months => e.intervalo_meses))::date) as prox,
        bool_and(e.lembrete_enviado_em is not null and e.lembrete_enviado_em >= hoje.d - 15) as avisado
      from equipamentos e join clientes c on c.id = e.cliente_id, hoje
      where e.ativo and c.status <> 'perdido' and coalesce(e.ultima_manutencao, e.instalado_em) is not null
        and (coalesce(e.ultima_manutencao, e.instalado_em) + make_interval(months => e.intervalo_meses))::date <= hoje.d + 7
      group by e.cliente_id
    )
    select
      (select count(*)::int from ordens o, hoje where o.status in ('agendado','aprovado','em_andamento') ${dele}
        and (o.agendado_para at time zone 'America/Araguaina')::date = hoje.d) as servicos,
      (select to_char(min(o.agendado_para at time zone 'America/Araguaina'), 'HH24:MI') from ordens o, hoje
        where o.status in ('agendado','aprovado') ${dele} and (o.agendado_para at time zone 'America/Araguaina')::date = hoje.d) as primeiro,
      (select count(*)::int from lemb where not avisado) as lembrar,
      (select count(*)::int from lemb, hoje where not avisado and prox < hoje.d) as atrasados,
      (select count(*)::int from ordens where status = 'aprovado' and agendado_para is null) as sem_data,
      (select count(*)::int from ordens, hoje where status = 'aprovado' and aprovado_por_nome is not null
        and aprovado_por_nome <> 'Equipe' and aprovado_em > now() - interval '1 day') as orc_aprovados,
      (select count(*)::int from fin_lancamentos, hoje where tipo = 'despesa' and status = 'pendente'
        and coalesce(vencimento, data) <= hoje.d) as pagar_qtd,
      (select coalesce(sum(valor), 0)::float8 from fin_lancamentos, hoje where tipo = 'despesa' and status = 'pendente'
        and coalesce(vencimento, data) <= hoje.d) as pagar_total,
      (select count(*)::int from fin_lancamentos, hoje where tipo = 'receita' and status = 'pendente'
        and coalesce(vencimento, data) <= hoje.d) as receber_qtd,
      (select coalesce(sum(valor), 0)::float8 from fin_lancamentos, hoje where tipo = 'receita' and status = 'pendente'
        and coalesce(vencimento, data) <= hoje.d) as receber_total,
      (select count(*)::int from ordens where status = 'concluido' and pago and recibo_assinado_em is null
        and concluido_em > now() - interval '30 days') as sem_assinatura,
      (select count(*)::int from clientes where etapa = 'novo') as sem_contato,
      (select count(*)::int from clientes, hoje where etapa in ('novo','contato','qualificado','orcamento')
        and proximo_contato <= hoje.d) as retornos,
      (select count(*)::int from ordens o, hoje where o.status = 'agendado' and o.confirmacao_enviada_em is null ${dele}
        and (o.agendado_para at time zone 'America/Araguaina')::date = hoje.d + 1) as confirmar,
      (select count(*)::int from contratos, hoje where ativo and proxima_visita <= hoje.d + 7
        and (fim is null or fim >= hoje.d)) as visitas,
      (select count(*)::int from contratos, hoje where ativo and fim between hoje.d and hoje.d + 30) as contratos_fim`;

  const linhas: string[] = [];
  if (r.servicos) linhas.push(`${r.servicos} serviço${r.servicos > 1 ? "s" : ""} hoje${r.primeiro ? ` (o 1º às ${r.primeiro})` : ""}`);
  if (r.confirmar) linhas.push(`${r.confirmar} serviço${r.confirmar > 1 ? "s" : ""} de amanhã para confirmar`);
  if (r.sem_contato) linhas.push(`${r.sem_contato} lead${r.sem_contato > 1 ? "s" : ""} sem contato`);
  if (r.retornos) linhas.push(`${r.retornos} retorno${r.retornos > 1 ? "s" : ""} de lead para hoje`);
  if (r.lembrar)
    linhas.push(`${r.lembrar} cliente${r.lembrar > 1 ? "s" : ""} para lembrar de higienização${r.atrasados ? ` (${r.atrasados} atrasado${r.atrasados > 1 ? "s" : ""})` : ""}`);
  if (r.orc_aprovados) linhas.push(`${r.orc_aprovados} orçamento${r.orc_aprovados > 1 ? "s" : ""} aprovado${r.orc_aprovados > 1 ? "s" : ""} pelo cliente esperando data`);
  if (r.sem_data) linhas.push(`${r.sem_data} serviço${r.sem_data > 1 ? "s" : ""} aprovado${r.sem_data > 1 ? "s" : ""} sem data`);
  if (quem.financeiro && r.visitas) linhas.push(`${r.visitas} visita${r.visitas > 1 ? "s" : ""} de PMOC para marcar`);
  if (quem.financeiro && r.contratos_fim) linhas.push(`${r.contratos_fim} contrato${r.contratos_fim > 1 ? "s" : ""} acabando em 30 dias`);
  if (quem.financeiro && r.pagar_qtd) linhas.push(`${r.pagar_qtd} conta${r.pagar_qtd > 1 ? "s" : ""} a pagar vencendo (${brl(r.pagar_total)})`);
  if (quem.financeiro && r.receber_qtd) linhas.push(`${brl(r.receber_total)} a receber em atraso`);
  if (r.sem_assinatura) linhas.push(`${r.sem_assinatura} recibo${r.sem_assinatura > 1 ? "s" : ""} sem assinatura`);
  if (!linhas.length) return null;

  // vai para a tela mais urgente
  const url = r.sem_contato || r.retornos ? "/sistema/crm" : r.lembrar ? "/sistema/manutencoes" : r.servicos ? "/sistema/agenda" : "/sistema";
  return { titulo: `Bom dia, equipe ${MARCA.nomeCurto}`, corpo: linhas.join(" · "), url, tag: "resumo-diario" };
}
