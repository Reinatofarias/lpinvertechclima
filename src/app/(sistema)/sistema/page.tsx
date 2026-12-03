import type { Metadata } from "next";
import Inicio from "@/components/sistema/Inicio";

export const metadata: Metadata = { title: "Início" };

export default function SistemaInicio() {
  return <Inicio />;
}
