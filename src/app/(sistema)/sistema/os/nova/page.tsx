import type { Metadata } from "next";
import FormOrdem from "@/components/sistema/os/FormOrdem";

export const metadata: Metadata = { title: "Novo orçamento · Sistema Invertech Palmas" };

export default async function NovaOrdemPage({
  searchParams,
}: {
  searchParams: Promise<{ cliente?: string; tipo?: string; equip?: string }>;
}) {
  const q = await searchParams;
  const cliente = Number(q.cliente) || undefined;
  const equip = (q.equip ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  return <FormOrdem key={`${cliente}-${q.tipo}-${q.equip}`} clienteInicial={cliente} tipoInicial={q.tipo} equipInicial={equip} />;
}
