import type { Metadata } from "next";
import Inicio from "@/components/sistema/Inicio";

export const metadata: Metadata = { title: "Início · Sistema Invertech Palmas" };

export default function SistemaInicio() {
  return <Inicio />;
}
