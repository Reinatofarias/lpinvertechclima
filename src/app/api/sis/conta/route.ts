import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessaoCom } from "@/lib/sistema/api";
import { conferirSenha, gerarHash, validarSenha } from "@/lib/sistema/usuarios";

// POST /api/sis/conta { atual, nova } → cada usuário troca a própria senha
export async function POST(request: Request) {
  const r = await exigirSessaoCom();
  if ("negado" in r) return r.negado;
  if (r.sessao.id === 0) {
    return NextResponse.json(
      { erro: "A senha do login principal é definida na Vercel (variável FINANCEIRO_SENHA)." },
      { status: 400 },
    );
  }
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  const erro = validarSenha(b.nova);
  if (erro) return NextResponse.json({ erro }, { status: 400 });
  try {
    const db = await banco();
    const [u] = await db<{ senha_hash: string }[]>`select senha_hash from usuarios where id = ${r.sessao.id}`;
    if (!u || !(await conferirSenha(String(b.atual ?? ""), u.senha_hash))) {
      return NextResponse.json({ erro: "A senha atual não confere." }, { status: 400 });
    }
    await db`update usuarios set senha_hash = ${await gerarHash(String(b.nova))} where id = ${r.sessao.id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
