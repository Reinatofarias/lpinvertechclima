import { EMPRESA, orcamentoVencido } from "./ordens";

// Follow-up de orçamento enviado: quando falar e o que dizer (seguro no navegador).
// Contatos no 1º, 3º, 7º e 14º dia depois do envio. Atrasou um, os próximos contam a partir do dia em que foi feito.

export const PASSOS = [
  { nome: "Confirmar que recebeu", espera: 2 },
  { nome: "Tirar dúvidas", espera: 4 },
  { nome: "Oferecer uma data", espera: 7 },
  { nome: "Última mensagem", espera: 3 },
] as const;

export const TOTAL_PASSOS = PASSOS.length;

/** Dias até o próximo passo, depois de fazer o contato de número `n` (1, 2, 3…). */
export const esperaDepois = (n: number) => PASSOS[Math.min(Math.max(n, 1), TOTAL_PASSOS) - 1].espera;

/**
 * falar = dia de contato; decidir = a cadência acabou sem resposta; conferir = a data marcada passou e ninguém aprovou;
 * aguardar = o próximo contato ainda não chegou; marcado = tem data futura; fora = lead já desqualificado.
 */
export type SituacaoFollowup = "falar" | "decidir" | "conferir" | "aguardar" | "marcado" | "fora";

interface OrcamentoFollowup {
  cliente_nome: string;
  tipo_servico: string;
  criado_em: string;
  validade_dias: number;
  retomadas: number;
}

/** Mensagem pronta do próximo contato. */
export function mensagemFollowup(o: OrcamentoFollowup, link: string) {
  const oi = `Olá, ${o.cliente_nome.split(" ")[0]}! Aqui é da ${EMPRESA.nome} ❄️`;
  const servico = `*${o.tipo_servico}*`;
  const vencido = orcamentoVencido(o);
  if (o.retomadas >= TOTAL_PASSOS - 1) {
    return `${oi}\n\nEsta é a minha última mensagem sobre o orçamento de ${servico}, para não incomodar. Se ainda quiser fazer, é só me responder por aqui. Se decidiu não fazer agora, pode me dizer o motivo? Ajuda a gente a melhorar.\n\n${link}`;
  }
  if (vencido) {
    return `${oi}\n\nO prazo do orçamento de ${servico} já passou. Ainda tem interesse? Se tiver, eu confiro o valor e atualizo para você.\n\n${link}`;
  }
  if (o.retomadas === 0) {
    return `${oi}\n\nPassando para confirmar se o orçamento de ${servico} chegou direitinho:\n${link}\n\nSe estiver tudo certo, dá para aprovar pelo próprio link.`;
  }
  if (o.retomadas === 1) {
    return `${oi}\n\nFicou alguma dúvida sobre o orçamento de ${servico}? Posso explicar o que está incluído ou ajustar alguma coisa.\n\n${link}`;
  }
  return `${oi}\n\nEstou organizando a agenda dos próximos dias. Quer que eu veja um horário para o seu serviço de ${servico}? Qual dia fica melhor para você?\n\n${link}`;
}
