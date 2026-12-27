// Tipos e utilidades de clientes, equipamentos e leads (seguro no navegador).

/** De quantos em quantos meses lembrar o cliente da limpeza, se ninguém mudar no aparelho. */
export const INTERVALO_PADRAO = 3;

export const soDigitos = (s: string) => s.replace(/\D/g, "");

/** Nome legível da origem a partir das UTMs / gclid. */
export function origemDoLead(u: {
  utm_source?: string | null;
  utm_medium?: string | null;
  gclid?: string | null;
}): string {
  const src = (u.utm_source ?? "").toLowerCase();
  if (u.gclid || (src === "google" && /cpc|ppc|paid|ads/.test((u.utm_medium ?? "").toLowerCase()))) return "Google Ads";
  if (/facebook|instagram|^fb$|^ig$|meta/.test(src)) return "Meta Ads";
  if (src) return `Site (${u.utm_source})`;
  return "Site (orgânico)";
}

export const ORIGENS = [
  "Indicação",
  "WhatsApp",
  "Instagram",
  "Google Ads",
  "Meta Ads",
  "Google (orgânico)",
  "Site (orgânico)",
  "Cliente antigo",
  "Outro",
];

export const TIPOS_EQUIPAMENTO = [
  "Split",
  "Split inverter",
  "Janela",
  "Cassete",
  "Piso-teto",
  "Multi split",
  "Duto",
  "VRF",
  "Chiller",
  "Geladeira / freezer",
  "Câmara fria",
  "Outro",
];

export const BTUS = [7000, 9000, 12000, 18000, 22000, 24000, 30000, 36000, 48000, 57000, 60000];

export interface Cliente {
  id: number;
  nome: string;
  telefone: string | null;
  email: string | null;
  documento: string | null;
  tipo: "pf" | "pj";
  endereco: string | null;
  bairro: string | null;
  cidade: string | null;
  referencia: string | null;
  observacao: string | null;
  status: "lead" | "cliente" | "perdido";
  origem: string | null;
  origem_detalhe: Record<string, string | null> | null;
  criado_em: string;
  // resumo (lista)
  qtd_equipamentos?: number;
  ultimo_servico?: string | null;
  total_gasto?: number;
}

export interface Equipamento {
  id: number;
  cliente_id: number;
  tipo: string;
  marca: string | null;
  modelo: string | null;
  btus: number | null;
  local: string | null;
  numero_serie: string | null;
  instalado_em: string | null;
  ultima_manutencao: string | null;
  intervalo_meses: number;
  lembrete_enviado_em: string | null;
  observacao: string | null;
  ativo: boolean;
}

export function nomeEquipamento(e: Pick<Equipamento, "tipo" | "marca" | "btus" | "local">) {
  return [e.tipo, e.marca, e.btus ? `${(e.btus / 1000).toLocaleString("pt-BR")}k BTUs` : null, e.local ? `· ${e.local}` : null]
    .filter(Boolean)
    .join(" ");
}

/** Próxima manutenção prevista (AAAA-MM-DD) ou null. */
export function proximaManutencao(e: Pick<Equipamento, "ultima_manutencao" | "instalado_em" | "intervalo_meses">) {
  const base = e.ultima_manutencao ?? e.instalado_em;
  if (!base) return null;
  const [y, m, d] = base.split("-").map(Number);
  const dt = new Date(y, m - 1 + (e.intervalo_meses || INTERVALO_PADRAO), Math.min(d, 28));
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

/** Link do WhatsApp com mensagem pronta. */
export function linkWhatsapp(telefone: string | null, mensagem: string) {
  let d = soDigitos(telefone ?? "");
  if (d && !d.startsWith("55")) d = `55${d}`;
  const base = d ? `https://wa.me/${d}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(mensagem)}`;
}

export function mascaraTelefone(v: string) {
  const d = soDigitos(v).slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
