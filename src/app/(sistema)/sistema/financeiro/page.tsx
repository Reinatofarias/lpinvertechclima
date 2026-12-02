import type { Metadata } from "next";
import Financeiro, { type Aba } from "@/components/sistema/financeiro/Financeiro";

export const metadata: Metadata = { title: "Financeiro · Sistema Invertech Palmas" };

const ABAS: Aba[] = ["visao", "lancar", "lancamentos", "caixinhas", "relatorios", "config"];

export default async function FinanceiroPage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string; tipo?: string }>;
}) {
  const q = await searchParams;
  const aba = ABAS.includes(q.aba as Aba) ? (q.aba as Aba) : "visao";
  const tipo = q.tipo === "receita" ? "receita" : q.tipo === "despesa" ? "despesa" : undefined;
  // key: ao vir de um atalho (+), a tela abre direto na aba certa
  return <Financeiro key={`${aba}-${tipo ?? ""}`} abaInicial={aba} tipoInicial={tipo} />;
}
