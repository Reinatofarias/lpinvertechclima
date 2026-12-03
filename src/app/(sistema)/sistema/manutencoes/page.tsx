import type { Metadata } from "next";
import Manutencoes from "@/components/sistema/manutencoes/Manutencoes";

export const metadata: Metadata = { title: "Manutenções" };

export default function ManutencoesPage() {
  return <Manutencoes />;
}
