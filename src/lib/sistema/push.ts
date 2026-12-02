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

let configurado: boolean | null = null;
export function pushConfigurado() {
  if (configurado !== null) return configurado;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return (configurado = false);
  setVapidDetails("https://invertechpalmas.com.br", pub, priv);
  return (configurado = true);
}

/** Envia para todos os celulares inscritos (ou só para um endpoint). Remove inscrições vencidas. */
export async function enviarAviso(db: Sql, aviso: Aviso, soEndpoint?: string): Promise<number> {
  if (!pushConfigurado()) return 0;
  const inscricoes = await db<{ id: number; endpoint: string; p256dh: string; auth: string }[]>`
    select id, endpoint, p256dh, auth from push_inscricoes
    ${soEndpoint ? db`where endpoint = ${soEndpoint}` : db``}`;
  const corpo = JSON.stringify({ titulo: aviso.titulo, corpo: aviso.corpo, url: aviso.url ?? "/sistema", tag: aviso.tag });
  let ok = 0;
  await Promise.all(
    inscricoes.map(async (s) => {
      try {
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, corpo, { TTL: 60 * 60 * 12, urgency: "normal" });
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
