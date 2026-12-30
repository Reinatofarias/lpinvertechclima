// Acerto de comissão com o técnico: vales e pagamentos (seguro no navegador).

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
  /** Comissão de todos os serviços concluídos, de qualquer mês. */
  comissao: number;
  vales: number;
  pago: number;
  /** comissao - vales - pago. Negativo = pegou mais do que tem a receber. */
  falta: number;
  itens: AcertoItem[];
  /** Gastos pessoais da pessoa que já estão no Financeiro e ainda não contam como vale. */
  gastos: Array<{ id: number; valor: number; data: string; descricao: string }>;
}
