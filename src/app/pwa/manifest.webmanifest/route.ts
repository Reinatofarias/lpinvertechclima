import { MARCA } from "@/lib/sistema/marca";

// Manifesto do app instalável, montado a partir da marca (white label).
export const dynamic = "force-static";

export function GET() {
  return new Response(
    JSON.stringify({
      name: MARCA.nome,
      short_name: MARCA.nomeCurto,
      description: `Sistema interno da ${MARCA.nome}`,
      lang: "pt-BR",
      start_url: "/sistema",
      scope: "/",
      display: "standalone",
      orientation: "portrait",
      background_color: "#ffffff",
      theme_color: "#ffffff",
      icons: [
        { src: "/pwa/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/pwa/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/pwa/icone-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    }),
    { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } },
  );
}
