import "server-only";
import type postgres from "postgres";
import { incluirAtendidos } from "./limpezas";
import { calcularComissoes } from "./tecnicosServidor";

// ============================================
// Estrutura do sistema de serviços (clientes, OS, PMOC, estoque…)
// Tudo com "if not exists": pode rodar em todo início de instância.
// ============================================

type Sql = ReturnType<typeof postgres>;

export async function criarEstruturaServicos(db: Sql) {
  // Equipe: as pessoas do financeiro também são a equipe (técnicos, comissão)
  await db`alter table fin_pessoas add column if not exists tecnico boolean not null default true`;
  await db`alter table fin_pessoas add column if not exists comissao_pct numeric(5,2) not null default 0`;
  await db`alter table fin_pessoas add column if not exists telefone text`;

  // Configurações gerais (link de avaliação do Google, textos das mensagens…)
  await db`
    create table if not exists sis_config (
      chave text primary key,
      valor text not null
    )`;

  // Clientes e leads (lead = cliente que ainda não fechou serviço)
  await db`
    create table if not exists clientes (
      id serial primary key,
      nome text not null,
      telefone text,
      telefone_digitos text,
      email text,
      documento text,
      tipo text not null default 'pf' check (tipo in ('pf','pj')),
      endereco text,
      bairro text,
      cidade text default 'Palmas',
      referencia text,
      observacao text,
      status text not null default 'cliente' check (status in ('lead','cliente','perdido')),
      origem text,
      origem_detalhe jsonb,
      criado_em timestamptz not null default now(),
      atualizado_em timestamptz not null default now()
    )`;
  await db`create index if not exists clientes_tel_idx on clientes (telefone_digitos)`;
  await db`create index if not exists clientes_status_idx on clientes (status, criado_em desc)`;

  // Contatos que chegaram pelo site (cada envio do pop-up)
  await db`
    create table if not exists leads_site (
      id serial primary key,
      cliente_id integer references clientes(id) on delete set null,
      nome text,
      telefone text,
      pagina text,
      origem text,
      campanha text,
      utm_source text,
      utm_medium text,
      utm_campaign text,
      utm_term text,
      utm_content text,
      gclid text,
      dados jsonb,
      criado_em timestamptz not null default now()
    )`;
  await db`create index if not exists leads_site_data_idx on leads_site (criado_em desc)`;

  // Equipamentos de cada cliente
  await db`
    create table if not exists equipamentos (
      id serial primary key,
      cliente_id integer not null references clientes(id) on delete cascade,
      tipo text not null default 'Split',
      marca text,
      modelo text,
      btus integer,
      local text,
      numero_serie text,
      instalado_em date,
      ultima_manutencao date,
      intervalo_meses integer not null default 6,
      lembrete_enviado_em date,
      observacao text,
      ativo boolean not null default true,
      criado_em timestamptz not null default now()
    )`;
  await db`create index if not exists equip_cliente_idx on equipamentos (cliente_id)`;

  // Contratos de PMOC / manutenção programada
  await db`
    create table if not exists contratos (
      id serial primary key,
      cliente_id integer not null references clientes(id) on delete cascade,
      nome text not null,
      valor_mensal numeric(14,2) not null default 0,
      dia_vencimento integer not null default 10 check (dia_vencimento between 1 and 28),
      inicio date not null,
      fim date,
      periodicidade_meses integer not null default 1,
      proxima_visita date,
      responsavel_tecnico text,
      observacao text,
      ativo boolean not null default true,
      criado_em timestamptz not null default now()
    )`;
  await db`
    create table if not exists contrato_cobrancas (
      contrato_id integer not null references contratos(id) on delete cascade,
      mes text not null,
      lancamento_id integer references fin_lancamentos(id) on delete set null,
      primary key (contrato_id, mes)
    )`;

  // Estoque
  await db`
    create table if not exists estoque_itens (
      id serial primary key,
      nome text not null,
      unidade text not null default 'un',
      quantidade numeric(14,3) not null default 0,
      minimo numeric(14,3) not null default 0,
      custo_unit numeric(14,2) not null default 0,
      preco_venda numeric(14,2) not null default 0,
      ativo boolean not null default true,
      criado_em timestamptz not null default now()
    )`;

  // Orçamentos e ordens de serviço (mesmo registro, muda o status)
  await db`
    create table if not exists ordens (
      id serial primary key,
      cliente_id integer not null references clientes(id),
      tipo_servico text not null,
      descricao text,
      status text not null default 'orcamento'
        check (status in ('orcamento','aprovado','agendado','em_andamento','concluido','cancelado')),
      agendado_para timestamptz,
      tecnico_id integer references fin_pessoas(id),
      equipamento_ids integer[] not null default '{}',
      itens jsonb not null default '[]',
      desconto numeric(14,2) not null default 0,
      valor_total numeric(14,2) not null default 0,
      forma_pagamento text,
      validade_dias integer not null default 7,
      garantia_dias integer not null default 90,
      garantia_ate date,
      checklist jsonb not null default '[]',
      observacao_cliente text,
      observacao_tecnico text,
      concluido_em timestamptz,
      lancamento_id integer references fin_lancamentos(id) on delete set null,
      pago boolean not null default false,
      contrato_id integer references contratos(id) on delete set null,
      comissao_pct numeric(5,2) not null default 0,
      comissao_valor numeric(14,2) not null default 0,
      avaliacao_pedida_em timestamptz,
      -- link público para o cliente (orçamento e recibo)
      token_publico text unique,
      aprovado_em timestamptz,
      aprovado_por_nome text,
      pago_em timestamptz,
      recibo_assinado_em timestamptz,
      recibo_assinatura text,
      recibo_assinado_por text,
      recibo_assinatura_ip text,
      criado_por_id integer references fin_pessoas(id),
      criado_em timestamptz not null default now(),
      atualizado_em timestamptz not null default now()
    )`;
  await db`create index if not exists ordens_agenda_idx on ordens (agendado_para)`;
  await db`create index if not exists ordens_cliente_idx on ordens (cliente_id)`;
  await db`create index if not exists ordens_status_idx on ordens (status)`;

  await db`
    create table if not exists ordem_fotos (
      id serial primary key,
      ordem_id integer not null references ordens(id) on delete cascade,
      etapa text not null default 'antes' check (etapa in ('antes','depois','outro')),
      mime text not null default 'image/jpeg',
      dados bytea not null,
      criado_em timestamptz not null default now()
    )`;
  await db`create index if not exists ordem_fotos_idx on ordem_fotos (ordem_id)`;

  await db`
    create table if not exists estoque_mov (
      id serial primary key,
      item_id integer not null references estoque_itens(id) on delete cascade,
      tipo text not null check (tipo in ('entrada','saida','ajuste')),
      quantidade numeric(14,3) not null,
      custo_unit numeric(14,2),
      ordem_id integer references ordens(id) on delete set null,
      lancamento_id integer references fin_lancamentos(id) on delete set null,
      data date not null default current_date,
      lancado_por_id integer references fin_pessoas(id),
      observacao text,
      criado_em timestamptz not null default now()
    )`;
  await db`create index if not exists estoque_mov_idx on estoque_mov (item_id, data)`;

  // Usuários com login próprio (técnicos e administradores)
  await db`
    create table if not exists usuarios (
      id serial primary key,
      login text not null unique,
      nome text not null,
      senha_hash text not null,
      papel text not null default 'tecnico' check (papel in ('admin','tecnico')),
      pessoa_id integer references fin_pessoas(id) on delete set null,
      ativo boolean not null default true,
      criado_em timestamptz not null default now(),
      ultimo_acesso timestamptz
    )`;

  // CRM: etapa do lead no funil, responsável e histórico de contatos
  await db`alter table clientes add column if not exists etapa text`;
  await db`alter table clientes add column if not exists etapa_em timestamptz`;
  await db`alter table clientes add column if not exists motivo_perda text`;
  await db`alter table clientes add column if not exists responsavel_id integer references fin_pessoas(id) on delete set null`;
  await db`alter table clientes add column if not exists proximo_contato date`;
  await db`alter table clientes add column if not exists primeiro_contato_em timestamptz`;
  await db`alter table clientes add column if not exists ultimo_contato_em timestamptz`;
  await db`create index if not exists clientes_etapa_idx on clientes (etapa, etapa_em desc)`;
  // leads antigos entram no funil
  await db`
    update clientes c set etapa = case
        when c.status = 'perdido' then 'desqualificado'
        when exists (select 1 from ordens o where o.cliente_id = c.id) then 'orcamento'
        else 'novo' end,
      etapa_em = coalesce(c.etapa_em, c.criado_em)
    where c.etapa is null and c.status in ('lead','perdido')`;
  await db`
    create table if not exists crm_atividades (
      id serial primary key,
      cliente_id integer not null references clientes(id) on delete cascade,
      tipo text not null,
      texto text,
      de_etapa text,
      para_etapa text,
      usuario text,
      pessoa_id integer references fin_pessoas(id) on delete set null,
      criado_em timestamptz not null default now()
    )`;
  await db`create index if not exists crm_atividades_cli_idx on crm_atividades (cliente_id, criado_em desc)`;

  // Técnico a caminho / chegou: hora e localização
  await db`
    create table if not exists ordem_checkins (
      id serial primary key,
      ordem_id integer not null references ordens(id) on delete cascade,
      tipo text not null check (tipo in ('a_caminho','chegou','saiu')),
      lat double precision,
      lng double precision,
      precisao double precision,
      usuario text,
      pessoa_id integer references fin_pessoas(id) on delete set null,
      criado_em timestamptz not null default now()
    )`;

  // Celulares que ativaram as notificações
  await db`
    create table if not exists push_inscricoes (
      id serial primary key,
      endpoint text not null unique,
      p256dh text not null,
      auth text not null,
      pessoa_id integer references fin_pessoas(id) on delete set null,
      aparelho text,
      criado_em timestamptz not null default now(),
      ultimo_envio timestamptz
    )`;

  // Ligação de lançamentos do financeiro com a OS / contrato
  await db`alter table fin_lancamentos add column if not exists ordem_id integer references ordens(id) on delete set null`;
  await db`alter table fin_lancamentos add column if not exists cliente_id integer references clientes(id) on delete set null`;

  // Compras parceladas no cartão: cada parcela é um lançamento, todas ligadas pelo parcelamento_id.
  // Lançamentos à vista ficam com essas colunas vazias.
  await db`alter table fin_lancamentos add column if not exists parcelamento_id uuid`;
  await db`alter table fin_lancamentos add column if not exists parcela_num smallint`;
  await db`alter table fin_lancamentos add column if not exists parcela_total smallint`;
  await db`alter table fin_lancamentos add column if not exists compra_valor numeric(14,2)`;
  await db`alter table fin_lancamentos add column if not exists compra_data date`;
  await db`create index if not exists fin_lanc_parcelamento_idx on fin_lancamentos (parcelamento_id) where parcelamento_id is not null`;

  // Kits de materiais (ex.: "Instalação parede com parede"): lista pronta de itens do estoque
  // para carregar no orçamento. padrao = carrega sozinho quando o orçamento é desse tipo de serviço.
  await db`
    create table if not exists estoque_kits (
      id serial primary key,
      nome text not null,
      tipo_servico text,
      padrao boolean not null default false,
      criado_em timestamptz not null default now()
    )`;
  await db`
    create table if not exists estoque_kit_itens (
      kit_id integer not null references estoque_kits(id) on delete cascade,
      item_id integer not null references estoque_itens(id) on delete cascade,
      qtd numeric(14,3) not null check (qtd > 0),
      por_aparelho boolean not null default false,
      primary key (kit_id, item_id)
    )`;
  // Materiais da OS: [{ estoque_item_id, qtd }]. O cliente vê nome e quantidade, nunca o custo.
  await db`alter table ordens add column if not exists materiais jsonb not null default '[]'`;
  // Quando o estoque saiu (null = ainda não saiu). Trava contra baixa em dobro.
  await db`alter table ordens add column if not exists estoque_baixado_em timestamptz`;
  // Custo, pelo cadastro do estoque, do que saiu (peças cobradas + materiais)
  await db`alter table ordens add column if not exists custo_material numeric(14,2) not null default 0`;
  // OS que já tinham dado baixa na conclusão (regra antiga) ficam marcadas como baixadas
  await db`
    update ordens set estoque_baixado_em = coalesce(concluido_em, now())
    where estoque_baixado_em is null and status = 'concluido'
      and exists (select 1 from estoque_mov m where m.ordem_id = ordens.id and m.tipo = 'saida')`;

  // Técnicos do serviço (um ou mais). ordens.tecnico_id continua sendo o primeiro da lista.
  await db`
    create table if not exists ordem_tecnicos (
      ordem_id integer not null references ordens(id) on delete cascade,
      pessoa_id integer not null references fin_pessoas(id) on delete cascade,
      posicao smallint not null default 0,
      parte_pct numeric(5,2),
      comissao_pct numeric(5,2) not null default 0,
      valor_parte numeric(14,2) not null default 0,
      comissao_valor numeric(14,2) not null default 0,
      primary key (ordem_id, pessoa_id)
    )`;
  await db`create index if not exists ordem_tecnicos_pessoa_idx on ordem_tecnicos (pessoa_id)`;
  // serviços de antes, com um técnico só
  await db`
    insert into ordem_tecnicos (ordem_id, pessoa_id, comissao_pct, valor_parte, comissao_valor)
    select o.id, o.tecnico_id, o.comissao_pct, case when o.status = 'concluido' then o.valor_total else 0 end, o.comissao_valor
    from ordens o where o.tecnico_id is not null
      and not exists (select 1 from ordem_tecnicos t where t.ordem_id = o.id)
    on conflict do nothing`;

  // A comissão passou a ser sobre o valor cheio do serviço (antes dividia entre os técnicos). Refaz os já concluídos, uma vez só.
  await db.begin(async (tx) => {
    const [primeira] = await tx`
      insert into sis_config (chave, valor) values ('comissao_valor_cheio', '1') on conflict do nothing returning chave`;
    if (!primeira) return;
    const equipe = await tx<{ ordem_id: number }[]>`
      select t.ordem_id from ordem_tecnicos t join ordens o on o.id = t.ordem_id
      where o.status = 'concluido' group by 1 having count(*) > 1`;
    for (const e of equipe) await calcularComissoes(tx, e.ordem_id);
  });

  // Contato com o cliente: confirmação da véspera e retomada de orçamento parado
  await db`alter table ordens add column if not exists confirmacao_enviada_em timestamptz`;
  await db`alter table ordens add column if not exists retomada_em timestamptz`;

  // Follow-up do orçamento: contatos feitos, dia do próximo, envio, primeira abertura pelo cliente e motivo de não fechar
  await db`alter table ordens add column if not exists retomadas integer not null default 0`;
  await db`alter table ordens add column if not exists proxima_retomada date`;
  await db`alter table ordens add column if not exists enviado_em timestamptz`;
  await db`alter table ordens add column if not exists visto_em timestamptz`;
  await db`alter table ordens add column if not exists motivo_perda text`;
  // Orçamentos que já estavam parados entram na cadência a partir de hoje (uma vez só)
  await db`
    with primeira as (
      insert into sis_config (chave, valor) values ('followup_inicio', '1') on conflict do nothing returning chave
    )
    update ordens set retomadas = case when retomada_em is null then 0 else 1 end,
      proxima_retomada = greatest((now() at time zone 'America/Araguaina')::date, (coalesce(retomada_em, criado_em) at time zone 'America/Araguaina')::date + 1)
    where status = 'orcamento' and exists (select 1 from primeira)`;

  // CRM: quando o cliente voltou a chamar (recomeça no funil) e quando a equipe foi cobrada pelo lead parado
  await db`alter table clientes add column if not exists ciclo_em timestamptz`;
  await db`alter table clientes add column if not exists cobrado_em timestamptz`;

  // Clientes cadastrados direto, com serviço na agenda, entram no funil com a data em que o serviço andou.
  // Visita de contrato não conta. Roda uma vez por cliente (só quem está sem etapa).
  await db`
    with alvo as (
      select o.cliente_id, bool_or(o.status <> 'orcamento') as fechou,
        coalesce(min(coalesce(o.aprovado_em, o.concluido_em, o.criado_em)) filter (where o.status <> 'orcamento'), min(o.criado_em)) as quando
      from ordens o join clientes c on c.id = o.cliente_id
      where c.etapa is null and o.status <> 'cancelado' and o.contrato_id is null
      group by o.cliente_id
    ), movidos as (
      update clientes c set etapa = case when a.fechou then 'ganho' else 'orcamento' end, etapa_em = a.quando
      from alvo a where c.id = a.cliente_id and c.etapa is null
      returning c.id, c.etapa, c.etapa_em
    )
    insert into crm_atividades (cliente_id, tipo, texto, para_etapa, usuario, criado_em)
    select id, 'etapa', 'Entrou no funil pela agenda', etapa, 'Sistema', etapa_em from movidos`;

  // Lembretes de limpeza: aparelho criado sozinho quando o cliente não tem nenhum cadastrado
  await db`alter table equipamentos add column if not exists automatico boolean not null default false`;
  await incluirAtendidos(db);
  // Lembrete a cada 3 meses (antes o padrão era 6). A troca dos já cadastrados roda uma vez só.
  await db`alter table equipamentos alter column intervalo_meses set default 3`;
  await db`
    with primeira as (
      insert into sis_config (chave, valor) values ('lembrete_3_meses', '1') on conflict do nothing returning chave
    )
    update equipamentos set intervalo_meses = 3 where intervalo_meses = 6 and exists (select 1 from primeira)`;

  // De quem é o celular que recebe avisos (0 = login principal; vazio = ainda não identificado)
  await db`alter table push_inscricoes add column if not exists usuario_id integer`;

  // Cargo e pagamento de cada funcionário. Cada linha vale do mês "desde" até a próxima: mudar o salário não mexe nos meses anteriores.
  await db`alter table fin_pessoas add column if not exists cargo text`;
  // gastos pessoais lançados no Financeiro contam como retirada na conta da pessoa
  await db`alter table fin_pessoas add column if not exists gastos_retirada boolean not null default false`;
  await db`
    create table if not exists pessoa_remuneracao (
      pessoa_id integer not null references fin_pessoas(id) on delete cascade,
      desde date not null check (extract(day from desde) = 1),
      salario numeric(14,2) not null default 0 check (salario >= 0),
      comissao_geral_pct numeric(5,2) not null default 0 check (comissao_geral_pct between 0 and 100),
      primary key (pessoa_id, desde)
    )`;

  // Vales e pagamentos de comissão. Apagar a saída no Financeiro apaga o acerto.
  await db`
    create table if not exists tecnico_acertos (
      id serial primary key,
      pessoa_id integer not null references fin_pessoas(id) on delete cascade,
      tipo text not null check (tipo in ('vale','pagamento')),
      valor numeric(14,2) not null check (valor > 0),
      data date not null,
      descricao text,
      lancamento_id integer unique references fin_lancamentos(id) on delete cascade,
      criou_lancamento boolean not null default false,
      criado_em timestamptz not null default now()
    )`;
  await db`create index if not exists tecnico_acertos_pessoa_idx on tecnico_acertos (pessoa_id)`;

  // Senhas erradas, para o bloqueio do login
  await db`
    create table if not exists login_tentativas (
      chave text primary key,
      falhas integer not null default 0,
      inicio timestamptz not null default now()
    )`;
}
