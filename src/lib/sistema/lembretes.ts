import { MARCA } from "./marca";
// Lembretes de manutenção: agrupamento por cliente e mensagem do WhatsApp (seguro no navegador).
import { nomeEquipamento } from "./clientes";

export interface LinhaLembrete {
  cliente_id: number;
  cliente_nome: string;
  telefone: string | null;
  bairro: string | null;
  status: string;
  tipo_cliente?: string;
  equipamento_id: number;
  tipo: string;
  marca: string | null;
  btus: number | null;
  local: string | null;
  ultima: string | null;
  proxima: string;
  lembrete_enviado_em: string | null;
  instalacao?: boolean; // ainda não teve limpeza: a data é da instalação
}

export interface ClienteLembrete {
  cliente_id: number;
  cliente_nome: string;
  telefone: string | null;
  bairro: string | null;
  empresa: boolean;
  proxima: string; // a mais próxima/atrasada
  ultima: string | null; // a mais antiga
  aparelhos: Array<{ id: number; nome: string; ultima: string | null; proxima: string; avisado: string | null }>;
  instalacao: boolean; // nenhum aparelho teve limpeza ainda, só a instalação
  avisadoEm: string | null; // se todos os aparelhos já foram avisados, a data do aviso
}

export const MSG_LEMBRETE_PADRAO =
  `Olá, {nome}! Aqui é da ${MARCA.nome} ❄️\n\n` +
  "A última higienização {aparelhos} foi em {data}. Já está na hora de fazer a limpeza de novo: " +
  "ar limpo evita mofo, mau cheiro, alergias e deixa a conta de luz mais baixa.\n\n" +
  "Quer que a gente agende um horário para você esta semana?";

/** Quem só teve a instalação ainda não fez limpeza com a gente: o texto padrão muda. */
const MSG_PRIMEIRA_LIMPEZA =
  `Olá, {nome}! Aqui é da ${MARCA.nome} ❄️\n\n` +
  "A instalação {aparelhos} foi em {data}. Já está na hora da primeira limpeza: " +
  "ar limpo evita mofo, mau cheiro, alergias e deixa a conta de luz mais baixa.\n\n" +
  "Quer que a gente agende um horário para você esta semana?";

export function agruparPorCliente(linhas: LinhaLembrete[]): ClienteLembrete[] {
  const m = new Map<number, ClienteLembrete>();
  for (const l of linhas) {
    const c =
      m.get(l.cliente_id) ??
      ({
        cliente_id: l.cliente_id,
        cliente_nome: l.cliente_nome,
        telefone: l.telefone,
        bairro: l.bairro,
        empresa: l.tipo_cliente === "pj",
        proxima: l.proxima,
        ultima: l.ultima,
        aparelhos: [],
        instalacao: true,
        avisadoEm: null,
      } as ClienteLembrete);
    c.aparelhos.push({ id: l.equipamento_id, nome: nomeEquipamento(l), ultima: l.ultima, proxima: l.proxima, avisado: l.lembrete_enviado_em });
    if (!l.instalacao) c.instalacao = false;
    if (l.proxima < c.proxima) c.proxima = l.proxima;
    if (l.ultima && (!c.ultima || l.ultima < c.ultima)) c.ultima = l.ultima;
    m.set(l.cliente_id, c);
  }
  for (const c of m.values()) {
    const datas = c.aparelhos.map((a) => a.avisado);
    c.avisadoEm = datas.every(Boolean) ? (datas as string[]).sort()[0] : null;
  }
  return [...m.values()].sort((a, b) => a.proxima.localeCompare(b.proxima));
}

export function montarMensagem(modelo: string, c: ClienteLembrete) {
  const data = c.ultima ? c.ultima.split("-").reverse().join("/") : "algum tempo";
  const aparelhos =
    c.aparelhos.length === 1
      ? `do seu ar-condicionado${c.aparelhos[0].nome.includes("·") ? ` (${c.aparelhos[0].nome.split("· ")[1]})` : ""}`
      : `dos seus ${c.aparelhos.length} aparelhos de ar-condicionado`;
  return (c.instalacao && modelo === MSG_LEMBRETE_PADRAO ? MSG_PRIMEIRA_LIMPEZA : modelo)
    .replaceAll("{nome}", c.empresa ? c.cliente_nome : c.cliente_nome.split(" ")[0])
    .replaceAll("{data}", data)
    .replaceAll("{aparelhos}", aparelhos);
}
