import type { Metadata } from "next";
import Resultados from "@/components/sistema/resultados/Resultados";

export const metadata: Metadata = { title: "Resultados · Sistema Invertech Palmas" };

export default function ResultadosPage() {
  return <Resultados />;
}
