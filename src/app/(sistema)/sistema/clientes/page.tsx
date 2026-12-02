import type { Metadata } from "next";
import ListaClientes from "@/components/sistema/clientes/ListaClientes";

export const metadata: Metadata = { title: "Clientes · Sistema Invertech Palmas" };

export default async function ClientesPage({
  searchParams,
}: {
  searchParams: Promise<{ novo?: string; status?: string }>;
}) {
  const q = await searchParams;
  const status = ["cliente", "lead", "perdido"].includes(q.status ?? "") ? q.status! : "todos";
  return <ListaClientes key={`${q.novo}-${status}`} abrirNovo={q.novo === "1"} statusInicial={status} />;
}
