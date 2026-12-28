import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import type postgres from "postgres";

// Notificações no celular (Web Push). Sem as chaves VAPID configuradas, não faz nada.

type Sql = ReturnType<typeof postgres>;

export interface Aviso {
  titulo: string;
  corpo: string;
  url?: string;
  tag?: string;
}

/** Espera máxima, em ms, sem resposta do servidor de notificações de um celular. */
const LIMITE_ENVIO = 5000;

let configurado: boolean | null = null;
export function pushConfigurado() {
  if (configurado !== null) return configurado;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return (configurado = false);
  setVapidDetails("https://invertechpalmas.com.br", pub, priv);
  return (configurado = true);
}

/** Para quem vai o aviso. Sem nada = todos os celulares inscritos. */
export interface Destino {
  endpoint?: string;
  /** admin = administradores e login principal; tecnico = perfil técnico; desconhecido = celular ainda sem dono identificado. */
  perfil?: "admin" | "tecnico" | "desconhecido";
  /** Pessoas da equipe (fin_pessoas). */
  pessoas?: number[];
}

/** Envia para os celulares do destino. Acesso desativado não recebe. Remove inscrições vencidas. */
export async function enviarAviso(db: Sql, aviso: Aviso, para: Destino = {}): Promise<number> {
  if (!pushConfigurado()) return 0;
  const inscricoes = await db<{ id: number; endpoint: string; p256dh: string; auth: string }[]>`
    select s.id, s.endpoint, s.p256dh, s.auth
    from push_inscricoes s left join usuarios u on u.id = s.usuario_id
    where (s.usuario_id is null or s.usuario_id = 0 or u.ativo)
    ${para.endpoint ? db`and s.endpoint = ${para.endpoint}` : db``}
    ${para.pessoas ? db`and u.pessoa_id = any(${para.pessoas})` : db``}
    ${para.perfil === "admin" ? db`and (s.usuario_id = 0 or u.papel = 'admin')` : db``}
    ${para.perfil === "tecnico" ? db`and u.papel = 'tecnico'` : db``}
    ${para.perfil === "desconhecido" ? db`and s.usuario_id is null` : db``}`;
  const corpo = JSON.stringify({ titulo: aviso.titulo, corpo: aviso.corpo, url: aviso.url ?? "/sistema", tag: aviso.tag });
  let ok = 0;
  await Promise.all(
    inscricoes.map(async (s) => {
      try {
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, corpo, {
          TTL: 60 * 60 * 12,
          urgency: "normal",
          timeout: LIMITE_ENVIO, // sem isso, um celular cujo servidor não responde prende a função por 300 segundos
        });
        ok++;
        await db`update push_inscricoes set ultimo_envio = now() where id = ${s.id}`;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await db`delete from push_inscricoes where id = ${s.id}`;
        else console.error("[push]", status, (e as Error).message);
      }
    }),
  );
  return ok;
}
