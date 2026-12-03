import type { Metadata } from "next";
import MinhaConta from "@/components/sistema/MinhaConta";

export const metadata: Metadata = { title: "Minha conta" };

export default function ContaPage() {
  return <MinhaConta />;
}
