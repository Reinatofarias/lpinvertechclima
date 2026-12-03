import type { Metadata } from "next";
import Equipe from "@/components/sistema/equipe/Equipe";

export const metadata: Metadata = { title: "Equipe" };

export default function EquipePage() {
  return <Equipe />;
}
