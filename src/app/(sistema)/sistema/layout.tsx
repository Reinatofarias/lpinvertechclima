import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, USUARIO_NOME, tokenValido } from "@/lib/sistema/auth";
import Shell from "@/components/sistema/Shell";

export const dynamic = "force-dynamic";

export default async function SistemaLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  if (!(await tokenValido(jar.get(SESSION_COOKIE)?.value))) redirect("/login");
  return <Shell usuario={USUARIO_NOME}>{children}</Shell>;
}
