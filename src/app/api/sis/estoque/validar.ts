import "server-only";

export const validarItem = (b: Record<string, unknown>) => {
  const nome = typeof b.nome === "string" ? b.nome.trim().slice(0, 80) : "";
  if (!nome) return { ok: false as const, erro: "Informe o nome do item." };
  const num = (x: unknown, casas = 2) => {
    const n = Number(String(x ?? "").replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 10 ** casas) / 10 ** casas : 0;
  };
  const numDireto = (x: unknown, casas = 2) => (typeof x === "number" ? Math.max(0, Math.round(x * 10 ** casas) / 10 ** casas) : num(x, casas));
  const unidade = ["un", "kg", "m", "l", "rolo", "cx"].includes(String(b.unidade)) ? String(b.unidade) : "un";
  return {
    ok: true as const,
    v: { nome, unidade, minimo: numDireto(b.minimo, 3), custo_unit: numDireto(b.custo_unit), preco_venda: numDireto(b.preco_venda) },
  };
};
