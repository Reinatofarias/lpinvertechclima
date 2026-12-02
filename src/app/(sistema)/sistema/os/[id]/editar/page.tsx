import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FormOrdem from "@/components/sistema/os/FormOrdem";

export const metadata: Metadata = { title: "Editar serviço · Sistema Invertech Palmas" };

export default async function EditarOrdemPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <FormOrdem ordemId={id} />;
}
