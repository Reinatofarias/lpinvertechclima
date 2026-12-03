import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, lerToken, podeAcessar } from "@/lib/sistema/auth";

// Protege o sistema interno e separa o que cada perfil pode abrir. O site público não passa por aqui.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const sessao = await lerToken(request.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/login") {
    if (sessao) return NextResponse.redirect(new URL("/sistema", request.url));
    return NextResponse.next();
  }

  if (!sessao) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ erro: "Sessão expirada. Entre de novo." }, { status: 401 });
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (!podeAcessar(sessao.papel, pathname, request.method)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ erro: "Seu perfil não tem acesso a isso. Fale com o administrador." }, { status: 403 });
    }
    return NextResponse.redirect(new URL("/sistema", request.url));
  }

  // As rotas conferem de novo com o perfil atualizado no banco
  const h = new Headers(request.headers);
  h.set("x-sis-caminho", pathname);
  h.set("x-sis-metodo", request.method);
  return NextResponse.next({ request: { headers: h } });
}

export const config = {
  matcher: ["/login", "/sistema/:path*", "/api/fin/:path*", "/api/sis/:path*"],
};
