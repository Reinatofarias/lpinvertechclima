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
  await db`
    update clientes set etapa = ${para}, etapa_em = now(), status = ${statusDaEtapa(para)},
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
