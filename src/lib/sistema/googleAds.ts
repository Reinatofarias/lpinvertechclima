import "server-only";
import type postgres from "postgres";

// Conversões do funil para o Google Ads buscar sozinho (arquivo CSV por HTTPS, com usuário e senha).
// Só vai o código do clique, a data e o valor: nenhum nome, telefone ou e-mail de cliente.

type Sql = ReturnType<typeof postgres>;

export const USUARIO_GADS = "google-ads";
export const CHAVE_SENHA_GADS = "gads_csv_senha";
export const CONVERSOES = { qualificado: "Lead qualificado (sistema)", fechado: "Serviço fechado (sistema)" } as const;

/** Na Central de Dados do Google cada conversão tem a própria conexão, por isso um arquivo para cada. */
export const ARQUIVOS = { qualificado: "qualificado.csv", fechado: "fechado.csv" } as const;

export interface Conversao {
  gclid: string;
  tipo: keyof typeof CONVERSOES;
  quando: string;
  valor: number | null;
  ordem: string;
}

/** Cada clique vale até o próximo clique do mesmo cliente. O Google só aceita cliques dos últimos 90 dias. */
export async function listarConversoes(db: Sql): Promise<Conversao[]> {
  return db<Conversao[]>`
    with cliques as (
      select ls.id, ls.cliente_id, ls.gclid, ls.criado_em as de,
        coalesce(lead(ls.criado_em) over (partition by ls.cliente_id order by ls.criado_em, ls.id), 'infinity') as ate
      from leads_site ls
      where ls.cliente_id is not null and ls.gclid is not null
        and ls.criado_em > now() - interval '89 days'
        -- gbraid/wbraid (iPhone) não servem na coluna do gclid; contatos antigos não guardavam o tipo
        and case when ls.dados->>'clique' is not null then ls.dados->>'clique' = 'gclid'
          else ls.gclid ~ '^(Cj|EAIaIQ)' end
        and ls.gclid ~ '^[A-Za-z0-9_-]{20,200}$'
    )
    select gclid, tipo, to_char(quando at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as quando, valor, ordem from (
      select q.gclid, 'qualificado' as tipo, min(a.criado_em) as quando, null::float8 as valor, 'LEAD-' || q.id as ordem
      from cliques q join crm_atividades a on a.cliente_id = q.cliente_id and a.criado_em >= q.de and a.criado_em < q.ate
        and a.para_etapa in ('qualificado','orcamento','ganho')
      group by q.id, q.gclid
      union all
      select q.gclid, 'fechado', o.aprovado_em, o.valor_total::float8, 'OS-' || o.id
      from cliques q join ordens o on o.cliente_id = q.cliente_id and o.aprovado_em >= q.de and o.aprovado_em < q.ate
        and o.status in ('aprovado','agendado','em_andamento','concluido') and o.valor_total > 0
    ) x order by quando`;
}

export function csvConversoes(ls: Conversao[]): string {
  const cab = "Google Click ID,Conversion Name,Conversion Time,Conversion Value,Conversion Currency,Order ID";
  return [cab, ...ls.map((c) => [c.gclid, CONVERSOES[c.tipo], c.quando, c.valor?.toFixed(2) ?? "", c.valor ? "BRL" : "", c.ordem].join(","))].join("\r\n") + "\r\n";
}
