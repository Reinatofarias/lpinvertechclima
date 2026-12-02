import "server-only";

const reData = /^\d{4}-\d{2}-\d{2}$/;
const int = (x: unknown) => (x === null || x === undefined || x === "" ? null : Number.isInteger(Number(x)) ? Number(x) : null);
const dinheiro = (x: unknown) => {
  if (x === null || x === undefined || x === "") return null;
  const n = Math.round(Number(String(x).replace(/\./g, "").replace(",", ".")) * 100) / 100;
  return Number.isFinite(n) && n > 0 ? n : null;
};
const valorNum = (x: unknown) =>
  typeof x === "number" ? Math.round(x * 100) / 100 : dinheiro(x);

export function validarCaixinha(b: Record<string, unknown>) {
  const nome = String(b.nome ?? "").trim().slice(0, 60);
  if (!nome) return { ok: false as const, erro: "Dê um nome para a caixinha." };
  const emoji = String(b.emoji ?? "💰").slice(0, 8) || "💰";
  const meta = b.meta === null || b.meta === "" || b.meta === undefined ? null : valorNum(b.meta);
  const prazo = b.prazo && reData.test(String(b.prazo)) ? String(b.prazo) : null;
  const centro = b.centro === "pessoal" ? "pessoal" : "empresa";
  const pessoa_id = centro === "pessoal" ? int(b.pessoa_id) : null;
  if (centro === "pessoal" && !pessoa_id) return { ok: false as const, erro: "Escolha de quem é a caixinha." };
  return { ok: true as const, v: { nome, emoji, meta, prazo, centro, pessoa_id } };
}

export function validarMov(b: Record<string, unknown>) {
  const tipo = b.tipo === "guardar" || b.tipo === "resgatar" || b.tipo === "rendimento" ? b.tipo : null;
  if (!tipo) return { ok: false as const, erro: "Escolha guardar, resgatar ou rendeu." };
  const valor = valorNum(b.valor);
  if (!valor) return { ok: false as const, erro: "Digite o valor." };
  const data = String(b.data ?? "");
  if (!reData.test(data)) return { ok: false as const, erro: "Informe a data." };
  const lancado_por_id = int(b.lancado_por_id);
  if (!lancado_por_id) return { ok: false as const, erro: "Toque em quem está lançando." };
  const observacao = String(b.observacao ?? "").trim().slice(0, 300) || null;
  return { ok: true as const, v: { tipo, valor, data, lancado_por_id, observacao } };
}
