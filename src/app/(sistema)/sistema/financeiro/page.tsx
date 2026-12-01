import type { Metadata } from "next";
import Financeiro from "@/components/sistema/financeiro/Financeiro";

export const metadata: Metadata = { title: "Financeiro · Sistema Invertech Palmas" };

export default function FinanceiroPage() {
  return <Financeiro />;
}
