import type { Metadata } from "next";
import { MARCA } from "@/lib/sistema/marca";
import PaginaPublica from "@/components/sistema/os/PaginaPublica";

// Página que o cliente abre pelo link do WhatsApp (orçamento e recibo). Sem login.
export const metadata: Metadata = {
  title: { absolute: `Seu serviço · ${MARCA.nome}` },
  robots: { index: false, follow: false },
};

export default async function OsPublicaPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PaginaPublica token={token} />;
}
