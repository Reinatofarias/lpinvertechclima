// Acerto com cada pessoa da equipe: comissão, salário, vales e pagamentos (seguro no navegador).

export interface AcertoItem {
  id: number;
  tipo: "vale" | "pagamento";
  valor: number;
  data: string;
  descricao: string | null;
  no_financeiro: boolean;
}

export interface AcertoTecnico {
  id: number;
  nome: string;
  comissao_pct: number;
  cargo: string | null;
  tecnico: boolean;
  /** Salário por mês e % sobre todos os serviços que valem hoje. */
  salario: number;
  comissao_geral_pct: number;
  /** Salários de todos os meses até o atual, e quantos meses são. */
  salarios: number;
  meses: number;
  /** Comissão de todos os serviços concluídos, de qualquer mês. */
  comissao: number;
  vales: number;
  pago: number;
  /** Gastos pessoais no Financeiro que contam como dinheiro já recebido (só para quem tem essa opção ligada). */
  retiradas: number;
  gastos_retirada: boolean;
  /** comissao + salarios - vales - pago - retiradas. Negativo = pegou mais do que tem a receber. */
  falta: number;
  itens: AcertoItem[];
  /** Gastos pessoais da pessoa que já estão no Financeiro e não foram marcados como vale. */
  gastos: Array<{ id: number; valor: number; data: string; descricao: string }>;
}
