import "server-only";
import type postgres from "postgres";
import type { Aviso } from "./push";
import { MARCA } from "./marca";

type Sql = ReturnType<typeof postgres>;

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Resumo do dia para a notificação da manhã. Devolve null se não houver nada. */
export async function montarResumo(db: Sql): Promise<Aviso | null> {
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
      (select count(*)::int from ordens o, hoje where o.status in ('agendado','aprovado','em_andamento')
        and (o.agendado_para at time zone 'America/Araguaina')::date = hoje.d) as servicos,
      (select to_char(min(o.agendado_para at time zone 'America/Araguaina'), 'HH24:MI') from ordens o, hoje
        where o.status in ('agendado','aprovado') and (o.agendado_para at time zone 'America/Araguaina')::date = hoje.d) as primeiro,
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
        and concluido_em > now() - interval '30 days') as sem_assinatura`;

  const linhas: string[] = [];
  if (r.servicos) linhas.push(`${r.servicos} serviço${r.servicos > 1 ? "s" : ""} hoje${r.primeiro ? ` (o 1º às ${r.primeiro})` : ""}`);
  if (r.lembrar)
    linhas.push(`${r.lembrar} cliente${r.lembrar > 1 ? "s" : ""} para lembrar de higienização${r.atrasados ? ` (${r.atrasados} atrasado${r.atrasados > 1 ? "s" : ""})` : ""}`);
  if (r.orc_aprovados) linhas.push(`${r.orc_aprovados} orçamento${r.orc_aprovados > 1 ? "s" : ""} aprovado${r.orc_aprovados > 1 ? "s" : ""} pelo cliente esperando data`);
  if (r.sem_data) linhas.push(`${r.sem_data} serviço${r.sem_data > 1 ? "s" : ""} aprovado${r.sem_data > 1 ? "s" : ""} sem data`);
  if (r.pagar_qtd) linhas.push(`${r.pagar_qtd} conta${r.pagar_qtd > 1 ? "s" : ""} a pagar vencendo (${brl(r.pagar_total)})`);
  if (r.receber_qtd) linhas.push(`${brl(r.receber_total)} a receber em atraso`);
  if (r.sem_assinatura) linhas.push(`${r.sem_assinatura} recibo${r.sem_assinatura > 1 ? "s" : ""} sem assinatura`);
  if (!linhas.length) return null;

  // vai para a tela mais urgente
  const url = r.lembrar ? "/sistema/manutencoes" : r.servicos ? "/sistema/agenda" : "/sistema";
  return { titulo: `Bom dia, equipe ${MARCA.nomeCurto}`, corpo: linhas.join(" · "), url, tag: "resumo-diario" };
}
