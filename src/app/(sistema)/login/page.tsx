import type { Metadata } from "next";
import MarcaLogo from "@/components/sistema/MarcaLogo";
import LoginForm from "@/components/sistema/LoginForm";
import { senhaConfigurada } from "@/lib/sistema/auth";
import { MARCA } from "@/lib/sistema/marca";
import InstalarApp from "@/components/sistema/InstalarApp";

export const metadata: Metadata = { title: "Entrar" };
export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <MarcaLogo altura={52} />
        </div>
        <div className="cartao p-6 sm:p-7">
          <h1 className="text-lg font-semibold">Entrar no sistema</h1>
          <p className="mt-1 mb-6 text-sm text-slate-500">Use o login e a senha que o administrador passou para você.</p>
          {senhaConfigurada() ? (
            <LoginForm />
          ) : (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-alerta">
              A senha do sistema ainda não foi configurada. Defina a variável <b>FINANCEIRO_SENHA</b> no projeto da Vercel e faça um novo deploy.
            </p>
          )}
        </div>
        <div className="mt-4">
          <InstalarApp variante="login" />
        </div>
        <p className="mt-8 text-center text-xs text-slate-400">
          {MARCA.nome} · {MARCA.cidade}
        </p>
      </div>
    </main>
  );
}
