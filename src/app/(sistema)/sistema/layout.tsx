import { redirect } from "next/navigation";
import { sessaoAtual } from "@/lib/sistema/api";
import Shell from "@/components/sistema/Shell";

export const dynamic = "force-dynamic";

export default async function SistemaLayout({ children }: { children: React.ReactNode }) {
  const s = await sessaoAtual();
  if (!s) redirect("/login");
  return (
    <Shell usuario={s.nome} login={s.login} papel={s.papel} pessoaId={s.pessoaId}>
      {children}
    </Shell>
  );
}
