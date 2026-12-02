import type { Metadata } from "next";
import Contratos from "@/components/sistema/contratos/Contratos";

export const metadata: Metadata = { title: "Contratos · Sistema Invertech Palmas" };

export default function ContratosPage() {
  return <Contratos />;
}
