import "server-only";

// Colunas devolvidas para as telas (datas como texto, valor como número).
export const SELECT_LANCAMENTO = `
  l.id, l.tipo, l.descricao, l.valor::float8 as valor,
  to_char(l.data, 'YYYY-MM-DD') as data,
  to_char(l.vencimento, 'YYYY-MM-DD') as vencimento,
  l.status, l.centro, l.pessoa_id, p.nome as pessoa_nome,
  l.categoria_id, c.nome as categoria_nome, l.forma_pagamento,
  l.lancado_por_id, lp.nome as lancado_por_nome, l.observacao,
  l.parcelamento_id, l.parcela_num, l.parcela_total, l.compra_valor::float8 as compra_valor,
  to_char(l.compra_data, 'YYYY-MM-DD') as compra_data
`;

export const FROM_LANCAMENTO = `
  from fin_lancamentos l
  left join fin_pessoas p on p.id = l.pessoa_id
  left join fin_categorias c on c.id = l.categoria_id
  left join fin_pessoas lp on lp.id = l.lancado_por_id
`;
