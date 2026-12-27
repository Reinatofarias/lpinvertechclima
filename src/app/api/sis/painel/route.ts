import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { nomesTecnicos, temTecnico } from "@/lib/sistema/tecnicosServidor";
import { proximoFollowup, situacaoFollowup } from "@/lib/sistema/followupServidor";
import { erroBanco, exigirSessaoCom } from "@/lib/sistema/api";

// GET /api/sis/painel → tela inicial: serviços de hoje, fila do que precisa de atenção, mês e leads recentes
export async function GET() {
  const r = await exigirSessaoCom();
  if ("negado" in r) return r.negado;
  const tecnico = r.sessao.papel === "tecnico";
  const minhaPessoa = tecnico ? r.sessao.pessoaId : null;
  try {
    const db = await banco();
    const hoje = await db`
      select o.id, o.tipo_servico, o.status, o.agendado_para, o.valor_total::float8 as valor_total,
        c.id as cliente_id, c.nome as cliente, c.bairro, c.telefone, ${nomesTecnicos(db)} as tecnico
      from ordens o join clientes c on c.id = o.cliente_id
      where o.status <> 'cancelado' ${minhaPessoa ? db`and (${temTecnico(db, minhaPessoa)} or o.tecnico_id is null)` : db``}
        and (o.agendado_para at time zone 'America/Araguaina')::date = (now() at time zone 'America/Araguaina')::date
      order by o.agendado_para`;

    const [f] = await db<
      {
        lembrar_atrasados: number;
        lembrar_semana: number;
        aprovados_sem_data: number;
        followup: number;
        followup_decidir: number;
        followup_conferir: number;
        leads_novos: number;
        sem_contato: number;
        retornos: number;
        confirmar: number;
        visitas: number;
        visitas_atrasadas: number;
        contratos_fim: number;
        pagar_qtd: number;
        pagar_total: number;
        receber_qtd: number;
        receber_total: number;
        nao_pagos: number;
        sem_assinatura: number;
        estoque_baixo: number;
      }[]
    >`
      with d as (select (now() at time zone 'America/Araguaina')::date as hoje),
      fu as (select ${situacaoFollowup(db)} as situacao from ordens o join clientes c on c.id = o.cliente_id where o.status = 'orcamento'),
      lemb as (
        select e.cliente_id,
          min((coalesce(e.ultima_manutencao, e.instalado_em) + make_interval(months => e.intervalo_meses))::date) as prox,
          bool_and(e.lembrete_enviado_em is not null and e.lembrete_enviado_em >= d.hoje - 15) as avisado
        from equipamentos e join clientes c on c.id = e.cliente_id, d
        where e.ativo and c.status <> 'perdido' and coalesce(e.ultima_manutencao, e.instalado_em) is not null
          and (coalesce(e.ultima_manutencao, e.instalado_em) + make_interval(months => e.intervalo_meses))::date <= d.hoje + 7
        group by e.cliente_id
      )
      select
        (select count(*)::int from lemb, d where not avisado and prox < d.hoje) as lembrar_atrasados,
        (select count(*)::int from lemb, d where not avisado and prox >= d.hoje) as lembrar_semana,
        (select count(*)::int from ordens where status = 'aprovado' and agendado_para is null) as aprovados_sem_data,
        (select count(*)::int from fu where situacao = 'falar') as followup,
        (select count(*)::int from fu where situacao = 'decidir') as followup_decidir,
        (select count(*)::int from fu where situacao = 'conferir') as followup_conferir,
        (select count(*)::int from clientes where etapa = 'novo') as sem_contato,
        (select count(*)::int from clientes, d where etapa in ('contato','qualificado','orcamento') and proximo_contato <= d.hoje) as retornos,
        (select count(*)::int from ordens o, d where o.status = 'agendado' and o.confirmacao_enviada_em is null
          ${minhaPessoa ? db`and (${temTecnico(db, minhaPessoa)} or o.tecnico_id is null)` : db``}
          and (o.agendado_para at time zone 'America/Araguaina')::date = d.hoje + 1) as confirmar,
        (select count(*)::int from contratos, d where ativo and proxima_visita <= d.hoje + 7 and (fim is null or fim >= d.hoje)) as visitas,
        (select count(*)::int from contratos, d where ativo and proxima_visita < d.hoje and (fim is null or fim >= d.hoje)) as visitas_atrasadas,
        (select count(*)::int from contratos, d where ativo and fim between d.hoje and d.hoje + 30) as contratos_fim,
        (select count(*)::int from clientes where status = 'lead' and etapa is distinct from 'novo' and criado_em > now() - interval '30 days'
          and not exists (select 1 from ordens o where o.cliente_id = clientes.id)) as leads_novos,
        (select count(*)::int from fin_lancamentos, d where tipo = 'despesa' and status = 'pendente' and coalesce(vencimento, data) <= d.hoje) as pagar_qtd,
        (select coalesce(sum(valor), 0)::float8 from fin_lancamentos, d where tipo = 'despesa' and status = 'pendente' and coalesce(vencimento, data) <= d.hoje) as pagar_total,
        (select count(*)::int from fin_lancamentos, d where tipo = 'receita' and status = 'pendente' and coalesce(vencimento, data) < d.hoje) as receber_qtd,
        (select coalesce(sum(valor), 0)::float8 from fin_lancamentos, d where tipo = 'receita' and status = 'pendente' and coalesce(vencimento, data) < d.hoje) as receber_total,
        (select count(*)::int from ordens where status = 'concluido' and not pago) as nao_pagos,
        (select count(*)::int from ordens where status = 'concluido' and pago and recibo_assinado_em is null
          and concluido_em > now() - interval '30 days') as sem_assinatura,
        (select count(*)::int from estoque_itens where ativo and minimo > 0 and quantidade <= minimo) as estoque_baixo`;

    const [mes] = await db<{ entradas: number; saidas: number; a_pagar: number; a_receber: number }[]>`
      with mes as (select date_trunc('month', (now() at time zone 'America/Araguaina'))::date as ini)
      select
        coalesce(sum(valor) filter (where tipo = 'receita'), 0)::float8 as entradas,
        coalesce(sum(valor) filter (where tipo = 'despesa'), 0)::float8 as saidas,
        coalesce(sum(valor) filter (where tipo = 'despesa' and status = 'pendente'), 0)::float8 as a_pagar,
        coalesce(sum(valor) filter (where tipo = 'receita' and status = 'pendente'), 0)::float8 as a_receber
      from fin_lancamentos, mes
      where data >= mes.ini and data < (mes.ini + interval '1 month')`;
    const [cx] = await db<{ total: number }[]>`
      select coalesce(sum(case when m.tipo = 'resgatar' then -m.valor else m.valor end), 0)::float8 as total
      from fin_caixinha_mov m join fin_caixinhas c on c.id = m.caixinha_id where not c.arquivada`;
    const leads = await db`
      select id, nome, telefone, origem, coalesce(ciclo_em, criado_em) as criado_em from clientes
      where etapa in ('novo','contato','qualificado','orcamento') or (etapa is null and status = 'lead')
      order by coalesce(ciclo_em, criado_em) desc limit 5`;

    // próximas limpezas a lembrar: vencidas primeiro, depois as que vêm aí
    const limpezas = await db`
      with d as (select (now() at time zone 'America/Araguaina')::date as hoje),
      p as (
        select e.cliente_id, min((coalesce(e.ultima_manutencao, e.instalado_em) + make_interval(months => e.intervalo_meses))::date) as prox,
          max(coalesce(e.ultima_manutencao, e.instalado_em)) as ultima,
          bool_and(e.lembrete_enviado_em is not null and e.lembrete_enviado_em >= d.hoje - 15) as avisado
        from equipamentos e, d where e.ativo and coalesce(e.ultima_manutencao, e.instalado_em) is not null group by e.cliente_id
      )
      select c.id, c.nome, to_char(p.ultima, 'YYYY-MM-DD') as ultima, to_char(p.prox, 'YYYY-MM-DD') as proxima,
        p.prox <= d.hoje + 7 as na_hora, count(*) over ()::int as total
      from p join clientes c on c.id = p.cliente_id, d
      where c.status <> 'perdido' and not p.avisado order by p.prox, c.nome limit 5`;

    // follow-up de orçamentos: os de hoje primeiro, depois os próximos dias
    const followups = await db`
      select *, count(*) over ()::int as total from (
        select o.id, c.nome, o.tipo_servico, o.retomadas, ${situacaoFollowup(db)} as situacao, to_char(${proximoFollowup(db)}, 'YYYY-MM-DD') as dia
        from ordens o join clientes c on c.id = o.cliente_id where o.status = 'orcamento'
      ) x where situacao in ('falar', 'decidir', 'aguardar') order by dia, id limit 5`;

    const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    const s = (n: number, um: string, varios: string) => (n === 1 ? um : varios);
    const fila = [
      f.sem_contato && {
        id: "semcontato",
        tom: "negativo",
        titulo: `${f.sem_contato} ${s(f.sem_contato, "lead sem contato", "leads sem contato")}`,
        detalhe: "Chegou e ninguém falou ainda. Quanto antes, mais chance de fechar",
        href: "/sistema/crm",
        acao: "Atender",
      },
      f.retornos && {
        id: "retornos",
        tom: "negativo",
        titulo: `${f.retornos} ${s(f.retornos, "lead para retornar", "leads para retornar")} hoje`,
        detalhe: "O dia combinado chegou, ou o cliente chamou de novo",
        href: "/sistema/crm",
        acao: "Retornar",
      },
      (f.followup || f.followup_decidir) && {
        id: "followup",
        tom: "negativo",
        titulo: `${f.followup + f.followup_decidir} ${s(f.followup + f.followup_decidir, "orçamento", "orçamentos")} para follow-up hoje`,
        detalhe: f.followup_decidir
          ? `${f.followup_decidir} sem resposta depois de todos os contatos: decida se encerra`
          : "A mensagem de cada cliente já está pronta",
        href: "/sistema/agenda?aba=orcamentos",
        acao: "Falar",
      },
      f.followup_conferir && {
        id: "conferir",
        tom: "alerta",
        titulo: `${f.followup_conferir} ${s(f.followup_conferir, "orçamento com a data já passada", "orçamentos com a data já passada")}`,
        detalhe: "O serviço foi feito? Conclua, remarque ou encerre",
        href: "/sistema/agenda?aba=orcamentos",
        acao: "Conferir",
      },
      f.confirmar && {
        id: "confirmar",
        tom: "alerta",
        titulo: `${f.confirmar} ${s(f.confirmar, "serviço", "serviços")} de amanhã para confirmar`,
        detalhe: "A mensagem para o cliente já está pronta",
        href: "/sistema/agenda?aba=amanha",
        acao: "Confirmar",
      },
      f.lembrar_atrasados && {
        id: "lembrar",
        tom: "negativo",
        titulo: `${f.lembrar_atrasados} ${s(f.lembrar_atrasados, "cliente com limpeza atrasada", "clientes com limpeza atrasada")}`,
        detalhe: f.lembrar_semana ? `e mais ${f.lembrar_semana} vencendo esta semana` : "Mande o lembrete pelo WhatsApp",
        href: "/sistema/manutencoes",
        acao: "Avisar",
      },
      !f.lembrar_atrasados && f.lembrar_semana && {
        id: "lembrar",
        tom: "alerta",
        titulo: `${f.lembrar_semana} ${s(f.lembrar_semana, "cliente precisa", "clientes precisam")} de limpeza esta semana`,
        detalhe: "Mande o lembrete pelo WhatsApp",
        href: "/sistema/manutencoes",
        acao: "Avisar",
      },
      f.pagar_qtd && {
        id: "pagar",
        tom: "negativo",
        titulo: `${f.pagar_qtd} ${s(f.pagar_qtd, "conta para pagar", "contas para pagar")} até hoje`,
        detalhe: brl(f.pagar_total),
        href: "/sistema/financeiro?aba=lancamentos",
        acao: "Ver contas",
      },
      f.visitas && {
        id: "visitas",
        tom: f.visitas_atrasadas ? "negativo" : "alerta",
        titulo: `${f.visitas} ${s(f.visitas, "visita", "visitas")} de PMOC para marcar`,
        detalhe: f.visitas_atrasadas ? `${f.visitas_atrasadas} já ${s(f.visitas_atrasadas, "passou", "passaram")} da data` : "Vencem nos próximos 7 dias",
        href: "/sistema/contratos",
        acao: "Marcar",
      },
      f.contratos_fim && {
        id: "contratosfim",
        tom: "alerta",
        titulo: `${f.contratos_fim} ${s(f.contratos_fim, "contrato acaba", "contratos acabam")} em até 30 dias`,
        detalhe: "Vale conversar sobre a renovação",
        href: "/sistema/contratos",
        acao: "Renovar",
      },
      f.aprovados_sem_data && {
        id: "agendar",
        tom: "alerta",
        titulo: `${f.aprovados_sem_data} ${s(f.aprovados_sem_data, "serviço aprovado", "serviços aprovados")} sem data`,
        detalhe: "O cliente já aprovou, falta marcar o dia",
        href: "/sistema/agenda?aba=abertos",
        acao: "Agendar",
      },
      f.leads_novos && {
        id: "leads",
        tom: "alerta",
        titulo: `${f.leads_novos} ${s(f.leads_novos, "lead esperando", "leads esperando")} orçamento`,
        detalhe: "Já conversaram, falta mandar o orçamento",
        href: "/sistema/crm",
        acao: "Atender",
      },
      f.receber_qtd && {
        id: "receber",
        tom: "alerta",
        titulo: `${brl(f.receber_total)} a receber em atraso`,
        detalhe: `${f.receber_qtd} ${s(f.receber_qtd, "lançamento", "lançamentos")} pendente${f.receber_qtd === 1 ? "" : "s"}`,
        href: "/sistema/financeiro?aba=lancamentos",
        acao: "Cobrar",
      },
      f.nao_pagos && {
        id: "naopagos",
        tom: "alerta",
        titulo: `${f.nao_pagos} ${s(f.nao_pagos, "serviço concluído", "serviços concluídos")} sem pagamento`,
        detalhe: "Marque como pago quando receber",
        href: "/sistema/agenda?aba=todos",
        acao: "Ver",
      },
      f.sem_assinatura && {
        id: "assinatura",
        tom: "info",
        titulo: `${f.sem_assinatura} ${s(f.sem_assinatura, "recibo sem assinatura", "recibos sem assinatura")}`,
        detalhe: "Reenvie o link para o cliente assinar",
        href: "/sistema/agenda?aba=todos",
        acao: "Ver",
      },
      f.estoque_baixo && {
        id: "estoque",
        tom: "info",
        titulo: `${f.estoque_baixo} ${s(f.estoque_baixo, "item acabando", "itens acabando")} no estoque`,
        detalhe: "Abaixo da quantidade mínima",
        href: "/sistema/estoque",
        acao: "Ver",
      },
    ].filter((x): x is Exclude<typeof x, 0 | false> => Boolean(x))
      // técnico não vê pendências de dinheiro
      .filter((x) => !tecnico || !["pagar", "receber", "visitas", "contratosfim"].includes(x.id));

    if (tecnico) return NextResponse.json({ hoje, fila, mes: null, caixinhas: null, leads, limpezas, followups });
    return NextResponse.json({ hoje, fila, mes, caixinhas: cx.total, leads, limpezas, followups });
  } catch (e) {
    return erroBanco(e);
  }
}
