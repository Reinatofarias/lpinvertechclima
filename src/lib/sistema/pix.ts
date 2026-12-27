import { MARCA } from "./marca";
// Pix "copia e cola" (BR Code estático com valor). Seguro no navegador.

export const TIPOS_CHAVE = [
  { id: "cnpj", nome: "CNPJ" },
  { id: "cpf", nome: "CPF" },
  { id: "telefone", nome: "Celular" },
  { id: "email", nome: "E-mail" },
  { id: "aleatoria", nome: "Chave aleatória" },
] as const;
export type TipoChave = (typeof TIPOS_CHAVE)[number]["id"];

export interface PixPublico {
  chave: string;
  nome: string;
  copia: string;
}

/** Chave no formato do Banco Central, ou null se não for válida para o tipo. */
export function normalizarChave(tipo: string, chave: string): string | null {
  const s = chave.trim();
  const dig = s.replace(/\D/g, "");
  switch (tipo) {
    case "cpf":
      return dig.length === 11 ? dig : null;
    case "cnpj": {
      const c = s.toUpperCase().replace(/[^0-9A-Z]/g, "");
      return /^[0-9A-Z]{12}\d{2}$/.test(c) ? c : null;
    }
    case "telefone": {
      const d = dig.length === 13 && dig.startsWith("55") ? dig.slice(2) : dig;
      return d.length === 11 ? `+55${d}` : null;
    }
    case "email":
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 77 ? s.toLowerCase() : null;
    case "aleatoria":
      return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s) ? s.toLowerCase() : null;
    default:
      return null;
  }
}

const campo = (id: string, v: string) => `${id}${String(v.length).padStart(2, "0")}${v}`;
const ascii = (s: string, max: number) =>
  s.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/\s+/g, " ").trim().slice(0, max).trim();

/** CRC16-CCITT (0xFFFF), o verificador do BR Code. */
export function crc16(s: string): string {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function copiaECola(o: { chave: string; nome: string; valor: number; txid: string }): string {
  const corpo =
    campo("00", "01") +
    campo("26", campo("00", "br.gov.bcb.pix") + campo("01", o.chave)) +
    campo("52", "0000") +
    campo("53", "986") +
    campo("54", o.valor.toFixed(2)) +
    campo("58", "BR") +
    campo("59", ascii(o.nome, 25) || "RECEBEDOR") +
    campo("60", ascii(MARCA.cidade.split(/[-/,]/)[0], 15).toUpperCase() || "BRASIL") +
    campo("62", campo("05", o.txid.replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***")) +
    "6304";
  return corpo + crc16(corpo);
}
