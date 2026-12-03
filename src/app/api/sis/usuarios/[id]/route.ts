import { NextResponse } from "next/server";
import { banco } from "@/lib/sistema/db";
import { erroBanco, exigirSessaoCom } from "@/lib/sistema/api";
import { gerarHash, validarSenha } from "@/lib/sistema/usuarios";

type Ctx = { params: Promise<{ id: string }> };

// PATCH /api/sis/usuarios/:id { nome?, papel?, pessoa_id?, ativo?, senha? }
export async function PATCH(request: Request, ctx: Ctx) {
  const r = await exigirSessaoCom();
  if ("negado" in r) return r.negado;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ erro: "Usuário inválido." }, { status: 400 });
  let b: Record<string, unknown> = {};
  try {
    b = await request.json();
  } catch {}
  if (id === r.sessao.id && (b.ativo === false || b.papel === "tecnico")) {
    return NextResponse.json({ erro: "Você não pode tirar o seu próprio acesso de administrador." }, { status: 400 });
  }
  if (b.senha !== undefined) {
    const erro = validarSenha(b.senha);
    if (erro) return NextResponse.json({ erro }, { status: 400 });
  }
  try {
    const db = await banco();
    const hash = b.senha !== undefined ? await gerarHash(String(b.senha)) : null;
    const [u] = await db`
      update usuarios set
        nome = coalesce(${typeof b.nome === "string" && b.nome.trim() ? b.nome.trim().slice(0, 80) : null}, nome),
        papel = coalesce(${b.papel === "admin" || b.papel === "tecnico" ? b.papel : null}, papel),
        pessoa_id = ${"pessoa_id" in b ? Number(b.pessoa_id) || null : db`pessoa_id`},
        ativo = coalesce(${typeof b.ativo === "boolean" ? b.ativo : null}, ativo),
        senha_hash = coalesce(${hash}, senha_hash)
      where id = ${id} returning id`;
    if (!u) return NextResponse.json({ erro: "Usuário não encontrado." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}

// DELETE /api/sis/usuarios/:id
export async function DELETE(_r: Request, ctx: Ctx) {
  const r = await exigirSessaoCom();
  if ("negado" in r) return r.negado;
  const id = Number((await ctx.params).id);
  if (id === r.sessao.id) return NextResponse.json({ erro: "Você não pode excluir o seu próprio login." }, { status: 400 });
  try {
    const db = await banco();
    await db`delete from usuarios where id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return erroBanco(e);
  }
}
