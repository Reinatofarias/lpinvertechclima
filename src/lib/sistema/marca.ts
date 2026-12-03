// Marca do sistema (white label).
// Para usar o sistema em outra empresa, troque os valores aqui ou defina as variáveis NEXT_PUBLIC_MARCA_*
// na Vercel. Tudo (menu, login, PDFs, mensagens de WhatsApp, notificações, página do cliente) lê daqui.

const env = (k: string) => (process.env[k] && String(process.env[k]).trim()) || undefined;

export const MARCA = {
  /** Nome completo da empresa, usado em PDFs, mensagens e página do cliente. */
  nome: env("NEXT_PUBLIC_MARCA_NOME") ?? "Invertech Clima",
  /** Nome curto, usado no menu, no app instalado e nas notificações. */
  nomeCurto: env("NEXT_PUBLIC_MARCA_NOME_CURTO") ?? "Invertech",
  /** Cidade e estado. */
  cidade: env("NEXT_PUBLIC_MARCA_CIDADE") ?? "Palmas - TO",
  telefone: env("NEXT_PUBLIC_MARCA_TELEFONE") ?? "(63) 99112-9517",
  /** WhatsApp só com números, com 55 + DDD. */
  whatsapp: env("NEXT_PUBLIC_MARCA_WHATSAPP") ?? "5563991129517",
  site: env("NEXT_PUBLIC_MARCA_SITE") ?? "invertechpalmas.com.br",
  /** Login mostrado na tela de entrada. */
  usuario: env("NEXT_PUBLIC_MARCA_USUARIO") ?? "invertechpalmas",
  /** Cor principal (botões, links, item ativo). Hex de 6 dígitos. */
  cor: env("NEXT_PUBLIC_MARCA_COR") ?? "#1F6FD1",
  /** Logo: "invertech" usa o logo desenhado; para outra empresa, o caminho de uma imagem em /public (ex.: "/marca/logo.svg"). Vazio = só o nome. */
  logo: env("NEXT_PUBLIC_MARCA_LOGO") ?? "invertech",
  /** Segmento, usado em textos de ajuda. */
  segmento: env("NEXT_PUBLIC_MARCA_SEGMENTO") ?? "climatização",
};

/** Iniciais para avatar quando não há logo. */
export function iniciaisMarca() {
  return MARCA.nomeCurto
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

/** Tons derivados da cor da marca, para as variáveis CSS. */
export function tonsMarca(hex = MARCA.cor) {
  const h = /^#?([0-9a-f]{6})$/i.exec(hex)?.[1] ?? "1F6FD1";
  const n = parseInt(h, 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const mix = (alvo: number, p: number) => rgb.map((c) => Math.round(c + (alvo - c) * p));
  const css = (a: number[]) => `rgb(${a.join(" ")})`;
  return {
    "--marca": css(rgb),
    "--marca-forte": css(mix(0, 0.18)),
    "--marca-tinta": css(mix(0, 0.45)),
    "--marca-suave": css(mix(255, 0.9)),
    "--marca-borda": css(mix(255, 0.7)),
  } as Record<string, string>;
}

/** Cor da marca como [r, g, b] (para os PDFs). */
export function rgbMarca(): [number, number, number] {
  const n = parseInt((/^#?([0-9a-f]{6})$/i.exec(MARCA.cor)?.[1] ?? "1F6FD1"), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
