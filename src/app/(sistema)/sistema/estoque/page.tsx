import type { Metadata } from "next";
import Estoque from "@/components/sistema/estoque/Estoque";

export const metadata: Metadata = { title: "Estoque" };

export default function EstoquePage() {
  return <Estoque />;
}
