import type { Metadata } from "next";
import Logo from "@/components/ui/Logo";
import LoginForm from "@/components/sistema/LoginForm";
import { senhaConfigurada } from "@/lib/sistema/auth";
import InstalarApp from "@/components/sistema/InstalarApp";

export const metadata: Metadata = { title: "Entrar · Sistema Invertech Palmas" };
export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-[#0A1628] via-[#0C2D6B] to-[#0A1628]">
      <div className="w-full max-w-sm">
        <div className="flex justify-center mb-6">
          <Logo isDarkBg width={220} height={61} />
        </div>
        <div className="bg-white rounded-2xl shadow-2xl p-7">
          <h1 className="font-outfit text-xl font-bold text-slate-900">Entrar no sistema</h1>
          <p className="text-sm text-slate-500 mt-1 mb-6">Acesso restrito à equipe Invertech Palmas.</p>
          {senhaConfigurada() ? (
            <LoginForm />
          ) : (
            <p className="text-sm rounded-lg bg-amber-50 text-amber-800 p-3">
              A senha do sistema ainda não foi configurada. Defina a variável <b>FINANCEIRO_SENHA</b> no
              projeto da Vercel e faça um novo deploy.
            </p>
          )}
        </div>
        <div className="mt-5">
          <InstalarApp variante="login" />
        </div>
        <p className="text-center text-xs text-white/50 mt-6">Invertech Clima · Palmas-TO</p>
      </div>
    </main>
  );
}
