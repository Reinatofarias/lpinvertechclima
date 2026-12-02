import type { Metadata } from "next";
import { notFound } from "next/navigation";
import DetalheOrdem from "@/components/sistema/os/DetalheOrdem";

export const metadata: Metadata = { title: "Serviço · Sistema Invertech Palmas" };

export default async function OrdemPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <DetalheOrdem id={id} />;
}
