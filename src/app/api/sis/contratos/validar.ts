import "server-only";

const reData = /^\d{4}-\d{2}-\d{2}$/;

export function validarContrato(b: Record<string, unknown>) {
  const cliente_id = Number(b.cliente_id);
  if (!Number.isInteger(cliente_id) || cliente_id <= 0) return { ok: false as const, erro: "Escolha o cliente." };
  const nome = typeof b.nome === "string" ? b.nome.trim().slice(0, 120) : "";
  if (!nome) return { ok: false as const, erro: "Dê um nome ao contrato." };
  const valor = Math.round(Math.max(0, Number(b.valor_mensal) || 0) * 100) / 100;
  const inicio = typeof b.inicio === "string" && reData.test(b.inicio) ? b.inicio : null;
  if (!inicio) return { ok: false as const, erro: "Informe a data de início." };
  const fim = typeof b.fim === "string" && reData.test(b.fim) ? b.fim : null;
  const proxima = typeof b.proxima_visita === "string" && reData.test(b.proxima_visita) ? b.proxima_visita : null;
  return {
    ok: true as const,
    v: {
      cliente_id,
      nome,
      valor_mensal: valor,
      dia_vencimento: Math.min(Math.max(Math.round(Number(b.dia_vencimento)) || 10, 1), 28),
      inicio,
      fim,
      periodicidade_meses: Math.min(Math.max(Math.round(Number(b.periodicidade_meses)) || 1, 1), 12),
      proxima_visita: proxima,
      responsavel_tecnico: typeof b.responsavel_tecnico === "string" ? b.responsavel_tecnico.slice(0, 120) || null : null,
      observacao: typeof b.observacao === "string" ? b.observacao.slice(0, 1000) || null : null,
      ativo: b.ativo !== false,
    },
  };
}
