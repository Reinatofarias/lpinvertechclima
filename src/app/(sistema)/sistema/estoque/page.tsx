import type { Metadata } from "next";
import Estoque from "@/components/sistema/estoque/Estoque";

export const metadata: Metadata = { title: "Estoque · Sistema Invertech Palmas" };

export default function EstoquePage() {
  return <Estoque />;
}
