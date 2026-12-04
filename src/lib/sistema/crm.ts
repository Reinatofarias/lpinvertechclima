// CRM: etapas do funil de leads (seguro no navegador).

export const ETAPAS = [
  { id: "novo", nome: "Novos", ajuda: "Chegou e ninguém falou ainda", cor: "#94a3b8" },
  { id: "contato", nome: "Em contato", ajuda: "Já falamos, entendendo a necessidade", cor: "#257de0" },
  { id: "qualificado", nome: "Qualificados", ajuda: "Tem interesse real e é atendível", cor: "#6a4ce2" },
  { id: "orcamento", nome: "Orçamento enviado", ajuda: "Esperando o cliente aprovar", cor: "#f2a600" },
  { id: "ganho", nome: "Fechados", ajuda: "Aprovou o orçamento", cor: "#12805c" },
  { id: "desqualificado", nome: "Desqualificados", ajuda: "Não vai virar serviço", cor: "#c8402f" },
] as const;

export type Etapa = (typeof ETAPAS)[number]["id"];
export const ehEtapa = (v: unknown): v is Etapa => ETAPAS.some((e) => e.id === v);
export const nomeEtapa = (id: string | null) => ETAPAS.find((e) => e.id === id)?.nome ?? "—";

export const MOTIVOS_PERDA = [
  "Só pesquisando preço",
  "Achou caro",
  "Não respondeu",
  "Fechou com outra empresa",
  "Fora da área de atendimento",
  "Serviço que não fazemos",
  "Número errado ou spam",
  "Outro",
];

export const TIPOS_ATIVIDADE = {
  whatsapp: "Mensagem no WhatsApp",
  ligacao: "Ligação",
  visita: "Visita",
  nota: "Anotação",
  etapa: "Mudou de etapa",
  site: "Chamou pelo site",
  sistema: "Sistema",
} as const;

export type TipoAtividade = keyof typeof TIPOS_ATIVIDADE;

/** Status do cadastro de acordo com a etapa. */
export function statusDaEtapa(e: Etapa): "lead" | "cliente" | "perdido" {
  return e === "ganho" ? "cliente" : e === "desqualificado" ? "perdido" : "lead";
}
