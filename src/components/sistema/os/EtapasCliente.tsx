import { Check } from "lucide-react";
import type { OrdemPublica } from "@/lib/sistema/ordens";

const dia = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }) : null;
const diaHora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : null;
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/** Andamento do serviço para o cliente. Só entra aqui o que interessa a ele: nada de estoque, comissão ou contatos internos. */
export default function EtapasCliente({ o }: { o: OrdemPublica }) {
  const concluido = o.status === "concluido";
  const andamento = o.status === "em_andamento";
  const aprovado = o.status !== "orcamento";
  const etapas = [
    { nome: "Orçamento enviado", feito: true, info: dia(o.criado_em) },
    { nome: "Orçamento aprovado", feito: aprovado, info: dia(o.aprovado_em) ?? (aprovado ? null : "Aguardando a sua aprovação") },
    {
      nome: "Serviço agendado",
      feito: concluido || andamento || (aprovado && Boolean(o.agendado_para)),
      info: aprovado ? (diaHora(o.agendado_para) ?? (concluido || andamento ? null : "Vamos combinar o melhor dia com você")) : null,
    },
    {
      nome: "Atendimento",
      feito: concluido || andamento,
      info: andamento
        ? o.chegou_em
          ? `Em andamento desde ${hora(o.chegou_em)}`
          : "Em andamento"
        : !concluido && o.a_caminho_em
          ? `Estamos a caminho desde ${hora(o.a_caminho_em)}`
          : null,
    },
    { nome: "Serviço concluído", feito: concluido, info: dia(o.concluido_em) },
    ...(o.valor_total > 0 ? [{ nome: "Pagamento", feito: o.pago, info: o.pago ? "Confirmado" : aprovado ? "Pendente" : null }] : []),
    { nome: "Recibo assinado", feito: Boolean(o.recibo_assinado_em), info: dia(o.recibo_assinado_em) },
  ];
  const atual = etapas.findIndex((e) => !e.feito);

  return (
    <div className="cartao p-5">
      <h2 className="text-[15px] font-semibold">Etapas do serviço</h2>
      <ol className="mt-3">
        {etapas.map((e, i) => (
          <li key={e.nome} className="relative flex gap-3 pb-4 last:pb-0" aria-current={i === atual ? "step" : undefined}>
            {i < etapas.length - 1 && <span className={`absolute bottom-0 left-[9px] top-5 w-0.5 ${e.feito ? "bg-marca" : "bg-slate-200"}`} />}
            <span
              className={`relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                e.feito ? "border-marca bg-marca text-white" : i === atual ? "border-marca bg-white" : "border-slate-300 bg-white"
              }`}
            >
              {e.feito && <Check size={12} strokeWidth={3} />}
            </span>
            <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3 text-sm">
              <span className={e.feito || i === atual ? "font-medium text-tinta" : "text-slate-500"}>
                {e.nome}
                <span className="sr-only">{e.feito ? " (feito)" : " (a fazer)"}</span>
              </span>
              {e.info && <span className="text-slate-500">{e.info}</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
