import "server-only";
import type postgres from "postgres";
import { dividirValor, partesValidas } from "./tecnicos";

type Tx = postgres.TransactionSql;
type Sql = ReturnType<typeof postgres>;

export interface TecnicoEntrada {
  id: number;
  /** undefined = não informado (mantém a divisão atual). null = por igual. */
  parte?: number | null;
}

/** Lê os técnicos do pedido. null = o pedido não fala de técnicos. Aceita também o campo antigo (tecnico_id). */
export function lerTecnicos(b: Record<string, unknown>): TecnicoEntrada[] | null {
  const id = (x: unknown) => (Number.isInteger(Number(x)) && Number(x) > 0 ? Number(x) : null);
  let lista: TecnicoEntrada[];
  if (Array.isArray(b.tecnicos)) {
    lista = b.tecnicos.flatMap((t: Record<string, unknown>) => {
      const n = id(t?.id);
      const vazio = t?.parte === null || t?.parte === undefined || t?.parte === "";
      return n ? [{ id: n, parte: vazio ? null : Math.round(Number(t.parte) * 100) / 100 }] : [];
    });
  } else if (Array.isArray(b.tecnico_ids)) {
    lista = b.tecnico_ids.flatMap((x) => (id(x) ? [{ id: id(x)! }] : []));
  } else if ("tecnico_id" in b) {
    lista = id(b.tecnico_id) ? [{ id: id(b.tecnico_id)! }] : [];
  } else return null;
  return lista.filter((t, i) => lista.findIndex((x) => x.id === t.id) === i).slice(0, 10);
}

/** Nomes dos técnicos da OS "o", na ordem em que foram escolhidos. */
export const nomesTecnicos = (db: Sql) => db`(
  select string_agg(tp.nome, ' e ' order by ot.posicao, ot.pessoa_id)
  from ordem_tecnicos ot join fin_pessoas tp on tp.id = ot.pessoa_id where ot.ordem_id = o.id)`;

/** A OS "o" é de algum destes técnicos? */
export const temTecnico = (db: Sql, pessoaId: number) => db`exists (
  select 1 from ordem_tecnicos ot where ot.ordem_id = o.id and ot.pessoa_id = ${pessoaId})`;

/** Grava os técnicos da OS. Devolve quem entrou agora. Em serviço já concluído, refaz a divisão e a comissão. */
export async function salvarTecnicos(tx: Tx, ordemId: number, lista: TecnicoEntrada[]): Promise<number[]> {
  const antes = await tx<{ pessoa_id: number }[]>`select pessoa_id from ordem_tecnicos where ordem_id = ${ordemId}`;
  const novos = lista.filter((t) => !antes.some((a) => a.pessoa_id === t.id)).map((t) => t.id);
  const mesmos = !novos.length && antes.length === lista.length;
  const semPartes = lista.every((t) => t.parte === undefined);
  if (mesmos && semPartes) return []; // ninguém entrou nem saiu: a divisão combinada continua

  const ids = lista.map((t) => t.id);
  await tx`delete from ordem_tecnicos where ordem_id = ${ordemId} and not (pessoa_id = any(${ids}))`;
  for (const [i, t] of lista.entries()) {
    await tx`
      insert into ordem_tecnicos (ordem_id, pessoa_id, posicao, parte_pct, comissao_pct)
      select ${ordemId}, p.id, ${i}, ${t.parte ?? null}, p.comissao_pct from fin_pessoas p where p.id = ${t.id}
      on conflict (ordem_id, pessoa_id) do update set posicao = excluded.posicao, parte_pct = excluded.parte_pct`;
  }
  const [o] = await tx<{ status: string }[]>`
    update ordens set tecnico_id = ${ids[0] ?? null}, atualizado_em = now() where id = ${ordemId} returning status`;
  if (o?.status === "concluido") await calcularComissoes(tx, ordemId);
  return novos;
}

/**
 * Divide o valor do serviço entre os técnicos e calcula a comissão de cada um sobre a parte dele.
 * pctAtual: usa a comissão cadastrada hoje em Equipe (na conclusão); sem ele, mantém a que já estava na OS.
 */
export async function calcularComissoes(tx: Tx, ordemId: number, pctAtual = false) {
  if (pctAtual) {
    await tx`update ordem_tecnicos t set comissao_pct = p.comissao_pct from fin_pessoas p
      where p.id = t.pessoa_id and t.ordem_id = ${ordemId}`;
  }
  const [o] = await tx<{ total: number }[]>`select valor_total::float8 as total from ordens where id = ${ordemId}`;
  const ts = await tx<{ pessoa_id: number; parte: number | null; pct: number }[]>`
    select pessoa_id, parte_pct::float8 as parte, comissao_pct::float8 as pct from ordem_tecnicos
    where ordem_id = ${ordemId} order by posicao, pessoa_id`;
  const partes = ts.map((t) => t.parte);
  const valores = dividirValor(o.total, partesValidas(partes) ? partes : partes.map(() => null));
  for (const [i, t] of ts.entries()) {
    await tx`update ordem_tecnicos set valor_parte = ${valores[i]},
        comissao_valor = round(${valores[i]}::numeric * ${t.pct}::numeric / 100, 2)
      where ordem_id = ${ordemId} and pessoa_id = ${t.pessoa_id}`;
  }
  await tx`update ordens set comissao_pct = ${ts[0]?.pct ?? 0},
      comissao_valor = (select coalesce(sum(comissao_valor), 0) from ordem_tecnicos where ordem_id = ${ordemId})
    where id = ${ordemId}`;
}
