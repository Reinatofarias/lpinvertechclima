import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "../globals.css";
import { MARCA, tonsMarca } from "@/lib/sistema/marca";

// Layout do sistema interno: sem Tag Manager, pop-up de lead ou rastreamento do site.

const plex = localFont({
  src: [
    { path: "./fontes/plex-sans.woff2", weight: "100 700", style: "normal" },
    { path: "./fontes/plex-sans-ext.woff2", weight: "100 700", style: "normal" },
  ],
  display: "swap",
  variable: "--font-plex",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export const metadata: Metadata = {
  title: { default: `Sistema ${MARCA.nomeCurto}`, template: `%s · ${MARCA.nomeCurto}` },
  description: `Sistema interno da ${MARCA.nome}.`,
  robots: { index: false, follow: false },
  // Instalável no celular (Adicionar à tela inicial)
  manifest: "/pwa/manifest.webmanifest",
  appleWebApp: { capable: true, title: MARCA.nomeCurto, statusBarStyle: "default" },
  icons: { apple: "/pwa/apple-icone.png" },
};

export default function SistemaRootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={`${plex.variable} h-full antialiased`}>
      <body className="sis min-h-full" style={tonsMarca() as React.CSSProperties}>
        {children}
      </body>
    </html>
  );
}
