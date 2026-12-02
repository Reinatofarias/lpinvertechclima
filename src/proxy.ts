import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, tokenValido } from "@/lib/sistema/auth";

// Protege o sistema interno. O site público não passa por aqui.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const logado = await tokenValido(request.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/login") {
    if (logado) return NextResponse.redirect(new URL("/sistema", request.url));
    return NextResponse.next();
  }

  if (logado) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ erro: "Sessão expirada. Entre de novo." }, { status: 401 });
  }
  const url = new URL("/login", request.url);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/login", "/sistema/:path*", "/api/fin/:path*", "/api/sis/:path*"],
};
