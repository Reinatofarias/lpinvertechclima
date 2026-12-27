import "server-only";
import type postgres from "postgres";
import { enviarAviso } from "./push";

type Sql = ReturnType<typeof postgres>;

/** Avisa no celular dos técnicos que receberam um serviço ou que o horário mudou. Só serviços já marcados. */
export async function avisarTecnicos(db: Sql, ordemId: number, o: { novos: number[]; remarcado: boolean; autor: number | null }) {
  const [s] = await db<{ status: string; tipo: string; cliente: string; bairro: string | null; quando: string | null; tecnicos: number[] }[]>`
    select o.status, o.tipo_servico as tipo, c.nome as cliente, c.bairro,
      to_char(o.agendado_para at time zone 'America/Araguaina', 'DD/MM "às" HH24:MI') as quando,
      array(select pessoa_id from ordem_tecnicos where ordem_id = o.id) as tecnicos
    from ordens o join clientes c on c.id = o.cliente_id where o.id = ${ordemId}`;
  if (!s?.quando || !["agendado", "em_andamento"].includes(s.status)) return;
  // quem fez a mudança não precisa ser avisado dela
  const novos = o.novos.filter((p) => p !== o.autor);
  const outros = o.remarcado ? s.tecnicos.filter((p) => p !== o.autor && !o.novos.includes(p)) : [];
  const corpo = [`${s.tipo} · ${s.cliente}`, s.bairro, s.quando].filter(Boolean).join(" · ");
  const base = { corpo, url: `/sistema/os/${ordemId}`, tag: `agenda-${ordemId}` };
  if (novos.length) await enviarAviso(db, { ...base, titulo: "Novo serviço para você" }, { pessoas: novos });
  if (outros.length) await enviarAviso(db, { ...base, titulo: "Horário do serviço mudou" }, { pessoas: outros });
}
