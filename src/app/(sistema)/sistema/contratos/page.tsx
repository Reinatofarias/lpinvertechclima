import type { Metadata } from "next";
import Contratos from "@/components/sistema/contratos/Contratos";

export const metadata: Metadata = { title: "Contratos" };

export default function ContratosPage() {
  return <Contratos />;
}
