import type { Metadata, Viewport } from "next";
import { Inter, Outfit } from "next/font/google";
import "../globals.css";

// Layout do sistema interno: sem Tag Manager, pop-up de lead ou rastreamento do site.

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });
const outfit = Outfit({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-outfit",
  weight: ["400", "500", "600", "700", "800"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0A1628",
};

export const metadata: Metadata = {
  title: "Sistema Invertech Palmas",
  description: "Sistema interno da Invertech Palmas.",
  robots: { index: false, follow: false },
  // Instalável no celular (Adicionar à tela inicial)
  manifest: "/pwa/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Invertech", statusBarStyle: "black-translucent" },
  icons: { apple: "/pwa/apple-icone.png" },
};

export default function SistemaRootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${outfit.variable} h-full antialiased`}>
      <body className="min-h-full bg-slate-100 text-slate-700">{children}</body>
    </html>
  );
}
