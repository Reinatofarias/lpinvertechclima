import type { Metadata } from "next";
import Equipe from "@/components/sistema/equipe/Equipe";

export const metadata: Metadata = { title: "Equipe · Sistema Invertech Palmas" };

export default function EquipePage() {
  return <Equipe />;
}
