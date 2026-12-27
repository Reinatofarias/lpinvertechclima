import "server-only";
import { INTERVALO_PADRAO, soDigitos } from "@/lib/sistema/clientes";

const txt = (x: unknown, max = 200) => {
  const s = typeof x === "string" ? x.trim().slice(0, max) : "";
  return s || null;
};
const reData = /^\d{4}-\d{2}-\d{2}$/;

export function validarCliente(b: Record<string, unknown>) {
  const nome = txt(b.nome, 120);
  if (!nome) return { ok: false as const, erro: "Informe o nome do cliente." };
  const telefone = txt(b.telefone, 30);
  return {
    ok: true as const,
    v: {
      nome,
      telefone,
      telefone_digitos: telefone ? soDigitos(telefone) : null,
      email: txt(b.email, 120),
      documento: txt(b.documento, 30),
      tipo: b.tipo === "pj" ? "pj" : "pf",
      endereco: txt(b.endereco, 200),
      bairro: txt(b.bairro, 80),
      cidade: txt(b.cidade, 80) ?? "Palmas",
      referencia: txt(b.referencia, 200),
      observacao: txt(b.observacao, 1000),
      status: b.status === "lead" ? "lead" : b.status === "perdido" ? "perdido" : "cliente",
      origem: txt(b.origem, 60),
    },
  };
}

export function validarEquipamento(b: Record<string, unknown>) {
  const tipo = txt(b.tipo, 40) ?? "Split";
  const int = (x: unknown) => {
    const n = Number(x);
    return x === "" || x === null || x === undefined || !Number.isFinite(n) ? null : Math.round(n);
  };
  const data = (x: unknown) => (typeof x === "string" && reData.test(x) ? x : null);
  const intervalo = Math.min(Math.max(int(b.intervalo_meses) ?? INTERVALO_PADRAO, 1), 36);
  return {
    ok: true as const,
    v: {
      tipo,
      marca: txt(b.marca, 40),
      modelo: txt(b.modelo, 60),
      btus: int(b.btus),
      local: txt(b.local, 60),
      numero_serie: txt(b.numero_serie, 60),
      instalado_em: data(b.instalado_em),
      ultima_manutencao: data(b.ultima_manutencao),
      intervalo_meses: intervalo,
      observacao: txt(b.observacao, 500),
      ativo: b.ativo === false ? false : true,
    },
  };
}
