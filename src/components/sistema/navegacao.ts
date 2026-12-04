import {
  ArrowDownCircle,
  ArrowUpCircle,
  BarChart3,
  BellRing,
  CalendarDays,
  CircleUser,
  FileSignature,
  FileText,
  Home,
  Kanban,
  Package,
  PiggyBank,
  Settings,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

// Mapa do sistema: seções do menu (agrupadas), ações do botão "Novo" e atalhos de teclado.

export interface Secao {
  href: string;
  nome: string;
  /** Nome curto para a barra do celular. */
  curto?: string;
  /** Para que serve, em uma linha (aparece na busca e no menu "Mais"). */
  ajuda: string;
  icone: LucideIcon;
  /** Tecla depois do "G" para ir direto (ex.: G e A = Agenda). */
  tecla: string;
  /** Outras palavras que a busca reconhece. */
  sinonimos?: string;
  /** Só administradores veem. */
  admin?: boolean;
}

export interface Grupo {
  nome: string | null;
  secoes: Secao[];
}

export const GRUPOS: Grupo[] = [
  {
    nome: null,
    secoes: [{ href: "/sistema", nome: "Início", ajuda: "O que precisa de você hoje", icone: Home, tecla: "i", sinonimos: "painel resumo hoje" }],
  },
  {
    nome: "Operação",
    secoes: [
      { href: "/sistema/agenda", nome: "Agenda e serviços", curto: "Agenda", ajuda: "Orçamentos, serviços marcados e concluídos", icone: CalendarDays, tecla: "a", sinonimos: "os ordem orçamento serviço" },
      { href: "/sistema/crm", nome: "Funil de leads", curto: "Funil", ajuda: "Leads do site em etapas: contato, qualificação e fechamento", icone: Kanban, tecla: "u", sinonimos: "crm kanban lead qualificado desqualificado vendas" },
      { href: "/sistema/manutencoes", nome: "Lembretes de limpeza", curto: "Lembretes", ajuda: "Clientes que precisam de nova higienização", icone: BellRing, tecla: "l", sinonimos: "manutenção higienização limpeza" },
      { href: "/sistema/clientes", nome: "Clientes e leads", curto: "Clientes", ajuda: "Cadastro, aparelhos e histórico de cada cliente", icone: Users, tecla: "c", sinonimos: "lead contato" },
    ],
  },
  {
    nome: "Dinheiro",
    secoes: [
      { href: "/sistema/financeiro", nome: "Financeiro", ajuda: "Entradas, saídas, caixinhas e relatórios", icone: Wallet, tecla: "f", sinonimos: "dinheiro lançamento conta caixinha relatório", admin: true },
      { href: "/sistema/contratos", nome: "Contratos PMOC", curto: "Contratos", ajuda: "Contratos mensais, cobranças e visitas", icone: FileSignature, tecla: "p", sinonimos: "pmoc mensalidade", admin: true },
    ],
  },
  {
    nome: "Gestão",
    secoes: [
      { href: "/sistema/estoque", nome: "Estoque", ajuda: "Peças e materiais, entradas e saídas", icone: Package, tecla: "e", sinonimos: "peça material gás" },
      { href: "/sistema/resultados", nome: "Resultados", ajuda: "De onde vêm os clientes e quanto rende cada campanha", icone: BarChart3, tecla: "r", sinonimos: "campanha anúncio roi", admin: true },
      { href: "/sistema/conta", nome: "Minha conta", ajuda: "Trocar a sua senha e ativar notificações", icone: CircleUser, tecla: "m", sinonimos: "senha perfil conta" },
      { href: "/sistema/equipe", nome: "Equipe e ajustes", curto: "Ajustes", ajuda: "Técnicos, comissão, notificações e configurações", icone: Settings, tecla: "q", sinonimos: "configuração equipe técnico notificação", admin: true },
    ],
  },
];

export const SECOES: Secao[] = GRUPOS.flatMap((g) => g.secoes);

export const secao = (href: string) => SECOES.find((s) => s.href === href)!;

/** Barra de baixo do celular: 2 seções, o botão Novo no meio, 1 seção e "Mais". */
export const BARRA: Secao[] = [secao("/sistema"), secao("/sistema/agenda"), secao("/sistema/crm")];

export interface AcaoNova {
  href: string;
  nome: string;
  ajuda: string;
  icone: LucideIcon;
  /** Tecla depois do "N" (ex.: N e O = novo orçamento). */
  tecla: string;
  admin?: boolean;
}

/** Ações do botão "Novo", na ordem de uso mais comum. */
export const ACOES_NOVO: AcaoNova[] = [
  { href: "/sistema/os/nova", nome: "Orçamento", ajuda: "Monte e envie pelo WhatsApp para o cliente aprovar", icone: FileText, tecla: "o" },
  { href: "/sistema/clientes?novo=1", nome: "Cliente", ajuda: "Cadastre o cliente e os aparelhos dele", icone: UserPlus, tecla: "c" },
  { href: "/sistema/financeiro?aba=lancar&tipo=receita", nome: "Entrada de dinheiro", ajuda: "Serviço recebido, Pix, venda", icone: ArrowUpCircle, tecla: "e", admin: true },
  { href: "/sistema/financeiro?aba=lancar&tipo=despesa", nome: "Saída de dinheiro", ajuda: "Conta paga, compra, combustível", icone: ArrowDownCircle, tecla: "s", admin: true },
  { href: "/sistema/financeiro?aba=caixinhas", nome: "Guardar na caixinha", ajuda: "Separe dinheiro para um objetivo", icone: PiggyBank, tecla: "g", admin: true },
];

export function secaoAtiva(pathname: string): Secao | undefined {
  if (pathname === "/sistema") return SECOES[0];
  if (pathname.startsWith("/sistema/os")) return secao("/sistema/agenda");
  return SECOES.filter((s) => s.href !== "/sistema").find((s) => pathname.startsWith(s.href));
}

/** Menu de acordo com o perfil de quem está logado. */
export function menuDoPerfil(admin: boolean) {
  const grupos = GRUPOS.map((g) => ({ ...g, secoes: g.secoes.filter((x) => admin || !x.admin) })).filter((g) => g.secoes.length);
  return {
    grupos,
    secoes: grupos.flatMap((g) => g.secoes),
    acoes: ACOES_NOVO.filter((a) => admin || !a.admin),
  };
}
