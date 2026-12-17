import "server-only";
import type postgres from "postgres";
import { TIPOS_SERVICO } from "@/lib/sistema/ordens";
import type { KitItem } from "@/lib/sistema/materiais";

export function validarKit(b: Record<string, unknown>) {
  const nome = typeof b.nome === "string" ? b.nome.trim().slice(0, 80) : "";
  if (!nome) return { ok: false as const, erro: "Dê um nome ao kit (ex.: Instalação parede com parede)." };
  const tipo = typeof b.tipo_servico === "string" && TIPOS_SERVICO.some((t) => t.nome === b.tipo_servico) ? b.tipo_servico : null;
  const mapa = new Map<number, KitItem>();
  for (const i of (Array.isArray(b.itens) ? b.itens : []).slice(0, 60) as Array<Record<string, unknown>>) {
    const item_id = Number(i?.item_id);
    const qtd = Math.round(Number(i?.qtd) * 1000) / 1000;
    if (!Number.isInteger(item_id) || item_id <= 0 || !(qtd > 0) || qtd >= 1_000_000) continue;
    mapa.set(item_id, { item_id, qtd, por_aparelho: i?.por_aparelho === true });
  }
  if (!mapa.size) return { ok: false as const, erro: "Coloque pelo menos um material no kit." };
  return { ok: true as const, v: { nome, tipo_servico: tipo, padrao: Boolean(tipo) && b.padrao === true, itens: [...mapa.values()] } };
}

type Tx = postgres.TransactionSql;

/** Grava os itens do kit e garante um só kit padrão por tipo de serviço. */
export async function gravarItensKit(tx: Tx, id: number, v: Extract<ReturnType<typeof validarKit>, { ok: true }>["v"]) {
  await tx`delete from estoque_kit_itens where kit_id = ${id}`;
  for (const i of v.itens) {
    await tx`insert into estoque_kit_itens (kit_id, item_id, qtd, por_aparelho)
      select ${id}, ${i.item_id}, ${i.qtd}, ${i.por_aparelho} where exists (select 1 from estoque_itens where id = ${i.item_id})`;
  }
  if (v.padrao) await tx`update estoque_kits set padrao = false where tipo_servico = ${v.tipo_servico} and id <> ${id}`;
}

