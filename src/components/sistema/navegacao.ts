import { BellRing, Home, Users, Wallet, type LucideIcon } from "lucide-react";

// Seções do sistema. As próximas etapas (Agenda, Estoque, Contratos…) entram aqui.

export interface Secao {
  href: string;
  nome: string;
  curto?: string;
  icone: LucideIcon;
}

export const SECOES: Secao[] = [
  { href: "/sistema", nome: "Início", icone: Home },
  { href: "/sistema/clientes", nome: "Clientes e leads", curto: "Clientes", icone: Users },
  { href: "/sistema/manutencoes", nome: "Manutenções", icone: BellRing },
  { href: "/sistema/financeiro", nome: "Financeiro", icone: Wallet },
];

/** Itens da barra de baixo no celular (o botão + fica no meio). */
export const BARRA: Secao[] = [SECOES[0], SECOES[1], SECOES[2], SECOES[3]];

/** Atalhos extras do botão + (ex.: novo orçamento, na etapa 2). */
export const ATALHOS_MAIS: Array<{ href: string; nome: string; icone: LucideIcon; cor: string }> = [];
