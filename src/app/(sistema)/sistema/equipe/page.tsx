import type { Metadata } from "next";
import Equipe from "@/components/sistema/equipe/Equipe";

export const metadata: Metadata = { title: "Equipe" };

export default async function EquipePage({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const { aba } = await searchParams;
  return <Equipe abaInicial={aba === "equipe" ? "equipe" : "acessos"} />;
}
