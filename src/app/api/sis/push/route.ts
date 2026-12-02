import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessao } from "@/lib/sistema/api";
import { pushConfigurado } from "@/lib/sistema/push";

// GET /api/sis/push → chave pública para o celular se inscrever
export async function GET() {
  const negado = await exigirSessao();
  if (negado) return negado;
  return NextResponse.json({ configurado: pushConfigurado(), publicKey: process.env.VAPID_PUBLIC_KEY ?? null });
}

// POST /api/sis/push { subscription: {endpoint, keys:{p256dh, auth}}, pessoa_id, aparelho }
export async function POST(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const sub = (b.subscription ?? {}) as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  if (!sub.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys?.auth) {
    return NextResponse.json({ erro: "Inscrição inválida." }, { status: 400 });
  }
  const pessoa = Number(b.pessoa_id) || null;
  const aparelho = typeof b.aparelho === "string" ? b.aparelho.slice(0, 120) : null;
  try {
    const db = await banco();
    await db`
      insert into push_inscricoes (endpoint, p256dh, auth, pessoa_id, aparelho)
      values (${sub.endpoint.slice(0, 1000)}, ${sub.keys.p256dh.slice(0, 200)}, ${sub.keys.auth.slice(0, 100)}, ${pessoa}, ${aparelho})
      on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth,
        pessoa_id = coalesce(excluded.pessoa_id, push_inscricoes.pessoa_id), aparelho = excluded.aparelho`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}

// DELETE /api/sis/push { endpoint }
export async function DELETE(request: Request) {
  const negado = await exigirSessao();
  if (negado) return negado;
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  if (typeof b.endpoint !== "string") return NextResponse.json({ erro: "Pedido inválido." }, { status: 400 });
  try {
    const db = await banco();
    await db`delete from push_inscricoes where endpoint = ${b.endpoint}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
