import "server-only";
import type postgres from "postgres";
import { nomeEtapa, statusDaEtapa, type Etapa } from "./crm";

type Sql = ReturnType<typeof postgres> | postgres.TransactionSql;

interface Quem {
  usuario?: string | null;
  pessoaId?: number | null;
}

/** Move o lead de etapa, mantém o status do cadastro e registra no histórico. */
export async function moverEtapa(db: Sql, clienteId: number, para: Etapa, quem: Quem = {}, motivo?: string | null, texto?: string) {
  const [atual] = await db<{ etapa: string | null; status: string }[]>`select etapa, status from clientes where id = ${clienteId}`;
  if (!atual || atual.etapa === para) return false;
  // quem já fez serviço ou tem contrato continua cliente em qualquer etapa (senão sairia dos lembretes de limpeza)
  const [{ antigo }] = await db<{ antigo: boolean }[]>`
    select exists(select 1 from ordens where cliente_id = ${clienteId} and status = 'concluido')
      or exists(select 1 from contratos where cliente_id = ${clienteId} and ativo) as antigo`;
  await db`
    update clientes set etapa = ${para}, etapa_em = now(), status = ${antigo ? "cliente" : statusDaEtapa(para)},
      motivo_perda = ${para === "desqualificado" ? (motivo ?? null) : null}, atualizado_em = now()
    where id = ${clienteId}`;
  await db`
    insert into crm_atividades (cliente_id, tipo, texto, de_etapa, para_etapa, usuario, pessoa_id)
    values (${clienteId}, 'etapa', ${texto ?? (motivo ? `Motivo: ${motivo}` : `${nomeEtapa(atual.etapa)} → ${nomeEtapa(para)}`)},
      ${atual.etapa}, ${para}, ${quem.usuario ?? "Sistema"}, ${quem.pessoaId ?? null})`;
  return true;
}

/** Avanço automático: só move para frente e nunca tira um lead de "fechado". */
const ORDEM: Etapa[] = ["novo", "contato", "qualificado", "orcamento", "ganho"];
export async function avancarAte(db: Sql, clienteId: number, para: Etapa, texto: string) {
  const [c] = await db<{ etapa: string | null; status: string }[]>`select etapa, status from clientes where id = ${clienteId}`;
  if (!c) return;
  // cliente antigo (fora do funil) só entra se for fechamento de lead
  if (!c.etapa) return;
  const i = ORDEM.indexOf(c.etapa as Etapa);
  if (c.etapa !== "desqualificado" && i >= ORDEM.indexOf(para)) return;
  await moverEtapa(db, clienteId, para, {}, null, texto);
}

/**
 * Quem já estava no cadastro chamou de novo pelo site.
 * Fechado, desqualificado ou fora do funil: recomeça em "Novos". Já em atendimento: fica onde está, com retorno para hoje.
 * Com serviço em aberto, não mexe (está falando do serviço dele).
 */
export async function voltouPeloSite(db: Sql, clienteId: number) {
  const [c] = await db<{ etapa: string | null; aberto: boolean }[]>`
    select etapa, exists(select 1 from ordens where cliente_id = ${clienteId}
      and status in ('aprovado','agendado','em_andamento')) as aberto
    from clientes where id = ${clienteId}`;
  if (!c || c.etapa === "novo") return;
  if (c.etapa === null || c.etapa === "ganho" || c.etapa === "desqualificado") {
    if (c.aberto) return;
    await db`update clientes set ciclo_em = now(), primeiro_contato_em = null, proximo_contato = null, cobrado_em = null
      where id = ${clienteId}`;
    await moverEtapa(db, clienteId, "novo", {}, null, "Voltou a chamar pelo site");
    return;
  }
  await db`update clientes set proximo_contato = least(proximo_contato, (now() at time zone 'America/Araguaina')::date),
    atualizado_em = now() where id = ${clienteId}`;
}
