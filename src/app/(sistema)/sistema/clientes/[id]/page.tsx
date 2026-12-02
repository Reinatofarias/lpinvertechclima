import type { Metadata } from "next";
import { notFound } from "next/navigation";
import DetalheCliente from "@/components/sistema/clientes/DetalheCliente";

export const metadata: Metadata = { title: "Cliente · Sistema Invertech Palmas" };

export default async function ClientePage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <DetalheCliente id={id} />;
}
