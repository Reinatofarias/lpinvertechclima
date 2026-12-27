// Técnicos de um serviço: nomes, textos e divisão do valor (seguro no navegador).

export interface TecnicoOrdem {
  id: number;
  nome: string;
  /** % do serviço que é desta pessoa. Vazio = dividido por igual. */
  parte_pct: number | null;
  /** Preenchidos na conclusão (só administrador recebe). */
  comissao_pct?: number;
  valor_parte?: number;
  comissao_valor?: number;
}

/** "Eduardo", "Eduardo e Diogo", "Eduardo, Diogo e Rheuba". */
export function nomesJuntos(nomes: string[]): string {
  if (nomes.length <= 1) return nomes[0] ?? "";
  return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** "o técnico Eduardo" ou "os técnicos Eduardo e Diogo". */
export const fraseTecnicos = (nomes: string[]) => (nomes.length > 1 ? `os técnicos ${nomesJuntos(nomes)}` : `o técnico ${nomes[0] ?? ""}`);

/** As partes informadas valem? Ou todas vazias (divide por igual) ou todas preenchidas somando 100%. */
export function partesValidas(partes: Array<number | null>): boolean {
  if (partes.every((p) => p === null)) return true;
  if (partes.some((p) => p === null || !Number.isFinite(p) || p < 0 || p > 100)) return false;
  return Math.abs(partes.reduce<number>((a, p) => a + (p ?? 0), 0) - 100) < 0.05;
}

/** Divide o valor em centavos entre os técnicos; a soma sempre bate com o total. */
export function dividirValor(total: number, partes: Array<number | null>): number[] {
  if (!partes.length) return [];
  const centavos = Math.round(total * 100);
  const pesos = partes.every((p) => p === null) ? partes.map(() => 1) : partes.map((p) => p ?? 0);
  const soma = pesos.reduce((a, p) => a + p, 0) || 1;
  const r = pesos.map((p) => Math.floor((centavos * p) / soma));
  let sobra = centavos - r.reduce((a, v) => a + v, 0);
  for (let i = 0; sobra > 0; i = (i + 1) % r.length) {
    if (pesos[i] > 0) {
      r[i]++;
      sobra--;
    }
  }
  return r.map((v) => v / 100);
}
