import "server-only";

// Webhooks do Make (planilha de leads). Só o servidor conhece estas URLs:
// o navegador manda o lead para /api/leads, que valida e repassa para cá.
// Para trocar a URL sem mexer no código, defina MAKE_WEBHOOK_URL e
// MAKE_PMOC_WEBHOOK_URL nas variáveis de ambiente da Vercel.
const PADRAO = "https://hook.us2.make.com/77s8uaihwldx1z41jh68frsi0ko8hk1y";
const PADRAO_PMOC = "https://hook.us2.make.com/iehwp8vyol92478vg2imq8u8rsjib4p6";

export function urlWebhookMake(pmoc: boolean) {
  return pmoc ? process.env.MAKE_PMOC_WEBHOOK_URL || PADRAO_PMOC : process.env.MAKE_WEBHOOK_URL || PADRAO;
}

/** Repassa o lead para o Make. Devolve true se o Make respondeu 2xx. */
export async function enviarParaMake(pmoc: boolean, dados: Record<string, unknown>) {
  try {
    const r = await fetch(urlWebhookMake(pmoc), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dados),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) console.error("[leads] Make respondeu", r.status);
    return r.ok;
  } catch (e) {
    console.error("[leads] falha ao enviar para o Make", e);
    return false;
  }
}
