// Técnicos de um serviço (seguro no navegador).

export interface TecnicoOrdem {
  id: number;
  nome: string;
  /** Preenchidos na conclusão (só administrador recebe). */
  comissao_pct?: number;
  comissao_valor?: number;
}

/** "Eduardo", "Eduardo e Diogo", "Eduardo, Diogo e Rheuba". */
export function nomesJuntos(nomes: string[]): string {
  if (nomes.length <= 1) return nomes[0] ?? "";
  return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** "o técnico Eduardo" ou "os técnicos Eduardo e Diogo". */
export const fraseTecnicos = (nomes: string[]) => (nomes.length > 1 ? `os técnicos ${nomesJuntos(nomes)}` : `o técnico ${nomes[0] ?? ""}`);

