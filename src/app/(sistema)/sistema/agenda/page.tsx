import type { Metadata } from "next";
import Agenda from "@/components/sistema/os/Agenda";

export const metadata: Metadata = { title: "Agenda" };

export default async function AgendaPage({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const q = await searchParams;
  const aba = q.aba === "abertos" || q.aba === "todos" || q.aba === "orcamentos" || q.aba === "amanha" ? q.aba : "dia";
  return <Agenda key={aba} abaInicial={aba} />;
}
