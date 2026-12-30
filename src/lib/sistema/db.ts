import "server-only";
import { createHash } from "node:crypto";
import postgres from "postgres";
import { criarEstruturaServicos } from "./schema";

// ============================================
// Banco do sistema (Postgres: Supabase ou Neon pela Vercel)
// Aceita DATABASE_URL (Neon) ou POSTGRES_URL (Supabase).
// ============================================

type Sql = ReturnType<typeof postgres>;

const globalForDb = globalThis as unknown as { __invertechSql?: Sql; __invertechSchema?: Promise<void>; __invertechUso?: number };

export function urlBanco(): string | undefined {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL;
}

/** Depois desse tempo parada, a conexão pode ter morrido com a função congelada: consulta nela ficaria sem resposta. */
const PARADA_MS = 15_000;
const LIMITE_PREPARO_MS = 40_000;

/** Troca as conexões por novas. As consultas em curso nas antigas têm 20 s para terminar. */
function trocarConexoes() {
  const antiga = globalForDb.__invertechSql;
  globalForDb.__invertechSql = undefined;
  antiga?.end({ timeout: 20 }).catch(() => {});
}

export function sql(): Sql {
  if (!globalForDb.__invertechSql) {
    const url = urlBanco();
    if (!url) throw new Error("SEM_BANCO");
    const local = /localhost|127\.0\.0\.1/.test(url);
    globalForDb.__invertechSql = postgres(url, {
      ssl: local ? false : "require",
      max: 3,
      idle_timeout: 20,
      connect_timeout: 10,
      prepare: false, // compatível com o pooler do Supabase (modo transação)
    });
  }
  return globalForDb.__invertechSql;
}

const CATEGORIAS_PADRAO: Array<[string, "receita" | "despesa"]> = [
  ["Serviços (instalação/manutenção)", "receita"],
  ["Venda de equipamentos", "receita"],
  ["Contratos / PMOC", "receita"],
  ["Salário / pró-labore", "receita"],
  ["Outras receitas", "receita"],
  ["Material e peças", "despesa"],
  ["Combustível e veículo", "despesa"],
  ["Ferramentas e equipamentos", "despesa"],
  ["Funcionários e diárias", "despesa"],
  ["Impostos e taxas", "despesa"],
  ["Marketing e anúncios", "despesa"],
  ["Aluguel", "despesa"],
  ["Contas (luz, água, internet, telefone)", "despesa"],
  ["Alimentação", "despesa"],
  ["Mercado", "despesa"],
  ["Saúde", "despesa"],
  ["Educação", "despesa"],
  ["Lazer", "despesa"],
  ["Cartão de crédito", "despesa"],
  ["Empréstimos e financiamentos", "despesa"],
  ["Outras despesas", "despesa"],
];

async function criarEstrutura(db: Sql) {
  await db`
    create table if not exists fin_pessoas (
      id serial primary key,
      nome text not null unique,
      ativo boolean not null default true,
      criado_em timestamptz not null default now()
    )`;
  await db`
    create table if not exists fin_categorias (
      id serial primary key,
      nome text not null,
      tipo text not null check (tipo in ('receita','despesa')),
      ativo boolean not null default true,
      criado_em timestamptz not null default now(),
      unique (nome, tipo)
    )`;
  await db`
    create table if not exists fin_lancamentos (
      id serial primary key,
      tipo text not null check (tipo in ('receita','despesa')),
      descricao text not null,
      valor numeric(14,2) not null check (valor > 0),
      data date not null,
      vencimento date,
      status text not null default 'pago' check (status in ('pago','pendente')),
      centro text not null check (centro in ('empresa','pessoal')),
      pessoa_id integer references fin_pessoas(id),
      categoria_id integer references fin_categorias(id),
      forma_pagamento text,
      lancado_por_id integer references fin_pessoas(id),
      observacao text,
      criado_em timestamptz not null default now(),
      atualizado_em timestamptz not null default now()
    )`;
  await db`create index if not exists fin_lanc_data_idx on fin_lancamentos (data)`;

  // Caixinhas (dinheiro guardado, estilo Nubank)
  await db`
    create table if not exists fin_caixinhas (
      id serial primary key,
      nome text not null,
      emoji text not null default '💰',
      meta numeric(14,2) check (meta is null or meta > 0),
      prazo date,
      centro text not null default 'empresa' check (centro in ('empresa','pessoal')),
      pessoa_id integer references fin_pessoas(id),
      arquivada boolean not null default false,
      criado_em timestamptz not null default now()
    )`;
  await db`
    create table if not exists fin_caixinha_mov (
      id serial primary key,
      caixinha_id integer not null references fin_caixinhas(id) on delete cascade,
      tipo text not null check (tipo in ('guardar','resgatar','rendimento')),
      valor numeric(14,2) not null check (valor > 0),
      data date not null,
      lancado_por_id integer references fin_pessoas(id),
      observacao text,
      criado_em timestamptz not null default now()
    )`;
  await db`create index if not exists fin_cx_mov_idx on fin_caixinha_mov (caixinha_id, data)`;

  await criarEstruturaServicos(db);

  const [{ n }] = await db<{ n: number }[]>`select count(*)::int as n from fin_pessoas`;
  if (n === 0) {
    await db`insert into fin_pessoas (nome) values ('Rheuba'), ('Eduardo') on conflict do nothing`;
  }
  const [{ c }] = await db<{ c: number }[]>`select count(*)::int as c from fin_categorias`;
  if (c === 0) {
    for (const [nome, tipo] of CATEGORIAS_PADRAO) {
      await db`insert into fin_categorias (nome, tipo) values (${nome}, ${tipo}) on conflict do nothing`;
    }
  }
}

/**
 * Cria as tabelas só quando esse código muda, não a cada instância: são dezenas de comandos, e cada
 * "alter table" espera (e faz esperar) quem está usando a tabela.
 */
async function prepararEstrutura(db: Sql) {
  // o próprio texto dos comandos é a versão: publicar sem mexer nas tabelas não roda nada
  const versao = createHash("sha1").update(criarEstrutura.toString() + criarEstruturaServicos.toString()).digest("hex");
  const pronta = async (q: Pick<Sql, "unsafe">) => {
    try {
      const r = await q.unsafe("select 1 from sis_config where chave = 'estrutura_versao' and valor = $1", [versao]);
      return r.length > 0;
    } catch (e) {
      if (e && typeof e === "object" && "code" in e && e.code === "42P01") return false; // banco novo
      throw e;
    }
  };
  if (await pronta(db)) return;
  // uma instância por vez; as outras esperam aqui e encontram tudo pronto
  await db.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(727401)`;
    if (await pronta(db)) return;
    await criarEstrutura(db);
    await db`insert into sis_config (chave, valor) values ('estrutura_versao', ${versao}) on conflict (chave) do update set valor = excluded.valor`;
  });
}

function comLimite<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([
    p,
    new Promise<never>((_, nao) => {
      t = setTimeout(() => nao(new Error("Banco demorou para responder")), ms);
    }),
  ]).finally(() => clearTimeout(t));
}

/** Devolve o cliente com as tabelas já criadas. */
export async function banco(): Promise<Sql> {
  const agora = Date.now();
  if (globalForDb.__invertechUso && agora - globalForDb.__invertechUso > PARADA_MS) trocarConexoes();
  globalForDb.__invertechUso = agora;
  if (!globalForDb.__invertechSchema) {
    globalForDb.__invertechSchema = comLimite(prepararEstrutura(sql()), LIMITE_PREPARO_MS).catch((e) => {
      globalForDb.__invertechSchema = undefined;
      trocarConexoes();
      throw e;
    });
  }
  await globalForDb.__invertechSchema;
  return sql();
}
