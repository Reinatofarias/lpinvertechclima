import "server-only";
import type postgres from "postgres";
import { enviarAviso, type Aviso } from "./push";
import { TOTAL_PASSOS } from "./followup";

type Banco = ReturnType<typeof postgres>;
type Sql = Banco | postgres.TransactionSql;

const HOJE = (db: Sql) => db`(now() at time zone 'America/Araguaina')::date`;

/** Dia do próximo contato. O "Retornar em" do lead, quando é mais tarde, segura a cadência. Usa ordens o + clientes c. */
export const proximoFollowup = (db: Sql) => db`
  greatest(coalesce(o.proxima_retomada, (coalesce(o.enviado_em, o.criado_em) at time zone 'America/Araguaina')::date + 1), c.proximo_contato)`;

/** Situação do orçamento na cadência (ver SituacaoFollowup). Nulo quando não é orçamento. Usa ordens o + clientes c. */
export const situacaoFollowup = (db: Sql) => db`
  case
    when o.status <> 'orcamento' then null
    when c.etapa = 'desqualificado' then 'fora'
    when (o.agendado_para at time zone 'America/Araguaina')::date < ${HOJE(db)} then 'conferir'
    when o.agendado_para is not null then 'marcado'
    when ${proximoFollowup(db)} > ${HOJE(db)} then 'aguardar'
    when o.retomadas >= ${TOTAL_PASSOS} then 'decidir'
    else 'falar'
  end`;

/** Aviso de vendas: administradores (quem atende) e celulares ainda sem dono identificado. Técnicos não recebem. */
export async function avisarAtendimento(db: Banco, aviso: Aviso) {
  const a = await enviarAviso(db, aviso, { perfil: "admin" });
  return a + (await enviarAviso(db, aviso, { perfil: "desconhecido" }));
}

/**
 * Aviso do dia: de manhã e, se ainda sobrar alguém, de novo à tarde (a partir das 15h).
 * Cada turno avisa uma vez só, mesmo que o agendamento rode várias vezes.
 */
export async function avisarFollowups(db: Banco) {
  const [t] = await db<{ turno: string }[]>`
    select to_char(now() at time zone 'America/Araguaina', 'YYYY-MM-DD')
      || case when extract(hour from now() at time zone 'America/Araguaina') >= 15 then ' tarde' else ' manha' end as turno`;
  const lista = await db<{ nome: string; situacao: string }[]>`
    select * from (
      select c.nome, ${situacaoFollowup(db)} as situacao, ${proximoFollowup(db)} as dia
      from ordens o join clientes c on c.id = o.cliente_id where o.status = 'orcamento'
    ) x where situacao in ('falar', 'decidir') order by dia`;
  if (!lista.length) return 0;
  const [vez] = await db`
    insert into sis_config (chave, valor) values ('followup_avisado_em', ${t.turno})
    on conflict (chave) do update set valor = excluded.valor where sis_config.valor <> excluded.valor
    returning chave`;
  if (!vez) return 0;
  const n = lista.length;
  const nomes = lista.slice(0, 3).map((l) => l.nome.split(" ")[0]).join(", ") + (n > 3 ? ` e mais ${n - 3}` : "");
  const tarde = t.turno.endsWith("tarde");
  return avisarAtendimento(db, {
    titulo: `${tarde ? "Ainda falta" : "Hoje tem"} follow-up de ${n} ${n === 1 ? "orçamento" : "orçamentos"}`,
    corpo: `${nomes}. A mensagem de cada um já está pronta.`,
    url: "/sistema/agenda?aba=orcamentos",
    tag: "followup",
  });
}
