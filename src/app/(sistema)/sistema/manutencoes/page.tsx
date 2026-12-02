import type { Metadata } from "next";
import Manutencoes from "@/components/sistema/manutencoes/Manutencoes";

export const metadata: Metadata = { title: "Manutenções · Sistema Invertech Palmas" };

export default function ManutencoesPage() {
  return <Manutencoes />;
}
