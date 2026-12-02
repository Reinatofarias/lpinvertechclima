import { BarChart3, BellRing, CalendarDays, FileSignature, FileText, Home, Package, UserCog, Users, Wallet, type LucideIcon } from "lucide-react";

// Seções do sistema (menu lateral / ☰). As 5 primeiras ficam na barra de baixo do celular.

export interface Secao {
  href: string;
  nome: string;
  curto?: string;
  icone: LucideIcon;
}

export const SECOES: Secao[] = [
  { href: "/sistema", nome: "Início", icone: Home },
  { href: "/sistema/agenda", nome: "Agenda e serviços", curto: "Agenda", icone: CalendarDays },
  { href: "/sistema/clientes", nome: "Clientes e leads", curto: "Clientes", icone: Users },
  { href: "/sistema/manutencoes", nome: "Manutenções", curto: "Lembretes", icone: BellRing },
  { href: "/sistema/financeiro", nome: "Financeiro", icone: Wallet },
  { href: "/sistema/contratos", nome: "Contratos PMOC", icone: FileSignature },
  { href: "/sistema/estoque", nome: "Estoque", icone: Package },
  { href: "/sistema/resultados", nome: "Resultados", icone: BarChart3 },
  { href: "/sistema/equipe", nome: "Equipe e ajustes", icone: UserCog },
];

/** Itens da barra de baixo no celular (o botão + fica no meio). */
export const BARRA: Secao[] = [SECOES[0], SECOES[1], SECOES[2], SECOES[3], SECOES[4]];

/** Atalhos extras do botão +. */
export const ATALHOS_MAIS: Array<{ href: string; nome: string; icone: LucideIcon; cor: string }> = [
  { href: "/sistema/os/nova", nome: "Novo orçamento", icone: FileText, cor: "text-amber-600 bg-amber-50" },
];
