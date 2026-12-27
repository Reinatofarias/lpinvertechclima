// Orçamentos e ordens de serviço: tipos, regras e textos (seguro no navegador).
import { MARCA } from "./marca";
import type { PixPublico } from "./pix";
import { fraseTecnicos, type TecnicoOrdem } from "./tecnicos";
import type { MaterialPublico, MaterialVisto } from "./materiais";

export const EMPRESA = {
  nome: MARCA.nome,
  cidade: MARCA.cidade,
  telefone: MARCA.telefone,
  whatsapp: MARCA.whatsapp,
  site: MARCA.site,
};

export type StatusOrdem = "orcamento" | "aprovado" | "agendado" | "em_andamento" | "concluido" | "cancelado";

export const STATUS: Record<StatusOrdem, { nome: string; cor: string }> = {
  orcamento: { nome: "Orçamento", cor: "selo-neutro" },
  aprovado: { nome: "Aprovado", cor: "selo-marca" },
  agendado: { nome: "Agendado", cor: "bg-violet-50 text-violet-700" },
  em_andamento: { nome: "Em andamento", cor: "selo-alerta" },
  concluido: { nome: "Concluído", cor: "selo-positivo" },
  cancelado: { nome: "Cancelado", cor: "selo-negativo" },
};

export interface TipoServico {
  nome: string;
  garantia: number; // dias
  atualizaManutencao: boolean; // marca a data da última manutenção dos aparelhos
  checklist: string[];
  itens: string[]; // sugestões de itens
}

export const TIPOS_SERVICO: TipoServico[] = [
  {
    nome: "Higienização",
    garantia: 30,
    atualizaManutencao: true,
    checklist: ["Limpeza dos filtros", "Limpeza da serpentina", "Limpeza da bandeja e do dreno", "Limpeza da turbina", "Limpeza da condensadora", "Teste de funcionamento"],
    itens: ["Higienização split até 12k", "Higienização split 18k a 24k", "Higienização split 30k+", "Higienização da condensadora"],
  },
  {
    nome: "Instalação",
    garantia: 90,
    atualizaManutencao: true,
    checklist: ["Fixação da evaporadora", "Fixação da condensadora", "Tubulação e isolamento", "Vácuo no sistema", "Teste de vazamento", "Dreno testado", "Parte elétrica conferida", "Teste de funcionamento"],
    itens: ["Instalação split até 12k", "Instalação split 18k a 24k", "Instalação split 30k+", "Metro adicional de tubulação", "Suporte da condensadora", "Disjuntor / material elétrico"],
  },
  {
    nome: "Manutenção preventiva",
    garantia: 30,
    atualizaManutencao: true,
    checklist: ["Limpeza dos filtros", "Verificação de pressão", "Verificação elétrica", "Verificação do dreno", "Teste de funcionamento"],
    itens: ["Manutenção preventiva por aparelho"],
  },
  {
    nome: "Conserto",
    garantia: 90,
    atualizaManutencao: false,
    checklist: ["Diagnóstico", "Troca de peça", "Teste de funcionamento"],
    itens: ["Mão de obra", "Capacitor", "Placa eletrônica", "Sensor", "Motor ventilador"],
  },
  {
    nome: "Carga de gás",
    garantia: 90,
    atualizaManutencao: false,
    checklist: ["Teste de vazamento", "Correção do vazamento", "Vácuo no sistema", "Carga de gás", "Teste de pressão e funcionamento"],
    itens: ["Carga de gás R410A", "Carga de gás R32", "Carga de gás R22", "Solda / correção de vazamento"],
  },
  {
    nome: "Desinstalação",
    garantia: 0,
    atualizaManutencao: false,
    checklist: ["Recolhimento do gás", "Retirada da evaporadora", "Retirada da condensadora", "Acabamento no local"],
    itens: ["Desinstalação split"],
  },
  {
    nome: "Visita técnica",
    garantia: 0,
    atualizaManutencao: false,
    checklist: ["Avaliação do local", "Diagnóstico"],
    itens: ["Visita técnica"],
  },
  {
    nome: "PMOC",
    garantia: 30,
    atualizaManutencao: true,
    checklist: ["Limpeza dos filtros", "Limpeza da serpentina", "Verificação do dreno", "Verificação elétrica", "Medição de temperatura", "Registro no plano PMOC"],
    itens: ["Visita PMOC"],
  },
  { nome: "Outro", garantia: 30, atualizaManutencao: false, checklist: [], itens: [] },
];

export const tipoServico = (nome: string) => TIPOS_SERVICO.find((t) => t.nome === nome) ?? TIPOS_SERVICO[TIPOS_SERVICO.length - 1];

export interface ItemOrdem {
  descricao: string;
  qtd: number;
  valor_unit: number;
  estoque_item_id?: number | null;
}

export interface ChecklistItem {
  item: string;
  feito: boolean;
}

export const totalItens = (itens: ItemOrdem[]) =>
  Math.round(itens.reduce((a, i) => a + (Number(i.qtd) || 0) * (Number(i.valor_unit) || 0), 0) * 100) / 100;

export interface Ordem {
  id: number;
  cliente_id: number;
  cliente_nome: string;
  cliente_telefone: string | null;
  cliente_endereco: string | null;
  cliente_bairro: string | null;
  cliente_cidade: string | null;
  tipo_servico: string;
  descricao: string | null;
  status: StatusOrdem;
  agendado_para: string | null;
  tecnico_id: number | null;
  tecnico_nome: string | null;
  tecnicos: TecnicoOrdem[];
  equipamento_ids: number[];
  itens: ItemOrdem[];
  desconto: number;
  valor_total: number;
  forma_pagamento: string | null;
  validade_dias: number;
  garantia_dias: number;
  garantia_ate: string | null;
  checklist: ChecklistItem[];
  observacao_cliente: string | null;
  observacao_tecnico: string | null;
  concluido_em: string | null;
  lancamento_id: number | null;
  pago: boolean;
  pago_em: string | null;
  token_publico: string;
  aprovado_em: string | null;
  aprovado_por_nome: string | null;
  recibo_assinado_em: string | null;
  recibo_assinado_por: string | null;
  recibo_assinatura?: string | null;
  avaliacao_pedida_em: string | null;
  comissao_valor: number;
  custo_material: number;
  estoque_baixado_em: string | null;
  criado_em: string;
  confirmacao_enviada_em: string | null;
  retomada_em: string | null;
  /** Materiais da instalação/serviço, com saldo e custo (só no detalhe). */
  materiais?: MaterialVisto[];
  fotos?: Array<{ id: number; etapa: string }>;
  equipamentos?: Array<{ id: number; tipo: string; marca: string | null; btus: number | null; local: string | null }>;
}

/** Dados que o cliente vê no link público (sem nada interno). */
export interface OrdemPublica {
  numero: number;
  tipo_servico: string;
  descricao: string | null;
  status: StatusOrdem;
  cliente_nome: string;
  endereco: string | null;
  agendado_para: string | null;
  tecnico_nome: string | null;
  itens: ItemOrdem[];
  desconto: number;
  valor_total: number;
  forma_pagamento: string | null;
  validade_dias: number;
  garantia_dias: number;
  garantia_ate: string | null;
  checklist: ChecklistItem[];
  observacao_cliente: string | null;
  criado_em: string;
  concluido_em: string | null;
  pago: boolean;
  pago_em: string | null;
  aprovado_em: string | null;
  aprovado_por_nome: string | null;
  recibo_assinado_em: string | null;
  recibo_assinado_por: string | null;
  recibo_assinatura: string | null;
  equipamentos: string[];
  /** Materiais que serão/foram usados: só nome e quantidade, sem preço. */
  materiais: MaterialPublico[];
  fotos: Array<{ id: number; etapa: string }>;
  /** Pix para pagar, quando há valor em aberto e a chave está cadastrada. */
  pix?: PixPublico | null;
}

export function linkPublico(origem: string, token: string) {
  return `${origem}/os/${token}`;
}

export function mensagemOrcamento(o: { cliente_nome: string; tipo_servico: string; valor_total: number }, link: string) {
  const nome = o.cliente_nome.split(" ")[0];
  const valor = o.valor_total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return `Olá, ${nome}! Aqui é da ${EMPRESA.nome} ❄️\n\nSegue o seu orçamento de *${o.tipo_servico}*: ${valor}.\nPara ver os detalhes e aprovar, é só abrir o link:\n${link}\n\nQualquer dúvida, estamos à disposição!`;
}

/** O orçamento já passou da validade? */
export const orcamentoVencido = (o: { criado_em: string; validade_dias: number }) =>
  Date.now() > new Date(o.criado_em).getTime() + o.validade_dias * 864e5;

/** Retomar a conversa de um orçamento sem resposta. */
export function mensagemRetomada(o: { cliente_nome: string; tipo_servico: string; criado_em: string; validade_dias: number }, link: string) {
  const nome = o.cliente_nome.split(" ")[0];
  const fim = orcamentoVencido(o)
    ? "O prazo dele já passou, mas se ainda tiver interesse eu confiro o valor e atualizo para você."
    : "Ficou alguma dúvida ou quer ajustar alguma coisa? Se estiver tudo certo, dá para aprovar pelo próprio link e já escolher o melhor dia.";
  return `Olá, ${nome}! Aqui é da ${EMPRESA.nome} ❄️\n\nPassando para saber se você conseguiu ver o orçamento de *${o.tipo_servico}*:\n${link}\n\n${fim}`;
}

/** Confirmação da véspera. */
export function mensagemConfirmacao(o: { cliente_nome: string; tipo_servico: string; agendado_para: string | null; tecnicos: TecnicoOrdem[] }) {
  const quando = o.agendado_para
    ? new Date(o.agendado_para).toLocaleString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : "";
  const com = o.tecnicos.length ? ` com ${fraseTecnicos(o.tecnicos.map((t) => t.nome))}` : "";
  return `Olá, ${o.cliente_nome.split(" ")[0]}! Aqui é da ${EMPRESA.nome} ❄️\n\nConfirmando o seu serviço de *${o.tipo_servico}*: ${quando}${com}.\n\nPode confirmar se está tudo certo para esse horário?`;
}

/** Cobrança de serviço concluído, com o link onde está o Pix. */
export function mensagemCobranca(o: { cliente_nome: string; tipo_servico: string; valor_total: number }, link: string) {
  const valor = o.valor_total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return `Olá, ${o.cliente_nome.split(" ")[0]}! Aqui é da ${EMPRESA.nome} ❄️\n\nO serviço de *${o.tipo_servico}* foi concluído. Valor: *${valor}*.\nPara ver os detalhes e pagar, é só abrir o link:\n${link}\n\nDepois de pagar, pode mandar o comprovante por aqui. Obrigado!`;
}

export function mensagemRecibo(o: { cliente_nome: string; tipo_servico: string; garantia_ate: string | null }, link: string) {
  const nome = o.cliente_nome.split(" ")[0];
  const garantia = o.garantia_ate ? `\nSua garantia vai até ${o.garantia_ate.split("-").reverse().join("/")}.` : "";
  return `Olá, ${nome}! Serviço de *${o.tipo_servico}* concluído ✅\n\nAqui está o seu recibo da ${EMPRESA.nome}.${garantia}\nPor favor, confira e assine pelo link (leva 10 segundos):\n${link}\n\nObrigado pela confiança!`;
}

export const FORMAS_RECEBIMENTO = ["Pix", "Dinheiro", "Cartão de débito", "Cartão de crédito", "Boleto", "Transferência"];
