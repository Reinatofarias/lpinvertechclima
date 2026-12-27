"use client";

import { useSessao } from "../sessao";
import { MARCA } from "@/lib/sistema/marca";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Snowflake,
  Trash2,
  UserCheck,
} from "lucide-react";
import {
  linkWhatsapp,
  nomeEquipamento,
  proximaManutencao,
  type Cliente,
  type Equipamento,
} from "@/lib/sistema/clientes";
import { dataBR, dinheiro, hojeISO } from "@/lib/sistema/formato";
import { Carregando, ErroApi, Vazio, api } from "../financeiro/comum";
import FormCliente from "./FormCliente";
import FormEquipamento from "./FormEquipamento";
import ServicosDoCliente from "./ServicosDoCliente";

export interface OrdemResumo {
  id: number;
  tipo_servico: string;
  status: string;
  valor_total: number;
  agendado_para: string | null;
  concluido_em: string | null;
  garantia_ate: string | null;
  recibo_assinado_em: string | null;
  tecnico_nome: string | null;
}

interface Dados {
  cliente: Cliente;
  equipamentos: Equipamento[];
  ordens: OrdemResumo[];
  contratos: Array<{ id: number; nome: string; valor_mensal: number; ativo: boolean }>;
  contatos: Array<{ id: number; pagina: string | null; origem: string | null; campanha: string | null; utm_campaign: string | null; utm_term: string | null; gclid: string | null; criado_em: string }>;
}

export default function DetalheCliente({ id }: { id: number }) {
  const { admin } = useSessao();
  const router = useRouter();
  const [d, setD] = useState<Dados | null>(null);
  const [erro, setErro] = useState<ErroApi | null>(null);
  const [rodada, setRodada] = useState(0);
  const [editar, setEditar] = useState(false);
  const [equip, setEquip] = useState<Equipamento | "novo" | null>(null);
  const [confirmarExcluir, setConfirmarExcluir] = useState(false);
  const [erroAcao, setErroAcao] = useState("");
  const recarregar = useCallback(() => setRodada((r) => r + 1), []);

  useEffect(() => {
    let ativo = true;
    api<Dados>(`/api/sis/clientes/${id}`)
      .then((j) => ativo && setD(j))
      .catch((e) => ativo && setErro(e instanceof ErroApi ? e : new ErroApi("Erro inesperado.", 500)));
    return () => {
      ativo = false;
    };
  }, [id, rodada]);

  if (erro) return <div className="cartao p-6 text-sm text-negativo">{erro.message}</div>;
  if (!d) return <Carregando />;
  const c = d.cliente;
  const hoje = hojeISO();
  const primeiroNome = c.nome.split(" ")[0];
  const enderecoCompleto = [c.endereco, c.bairro, c.cidade].filter(Boolean).join(", ");
  const garantia = d.ordens.find((o) => o.garantia_ate && o.garantia_ate >= hoje && o.status === "concluido");

  async function virarCliente() {
    await api(`/api/sis/clientes/${c.id}`, { method: "PUT", body: JSON.stringify({ ...c, status: "cliente" }) });
    recarregar();
  }

  async function excluir() {
    setErroAcao("");
    try {
      await api(`/api/sis/clientes/${c.id}`, { method: "DELETE" });
      router.push("/sistema/clientes");
    } catch (e) {
      setErroAcao(e instanceof Error ? e.message : "Erro ao excluir.");
      setConfirmarExcluir(false);
    }
  }

  return (
    <div className="space-y-5">
      <Link href="/sistema/clientes" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500">
        <ArrowLeft size={16} /> Clientes
      </Link>

      {/* Cabeçalho */}
      <div className="cartao p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold text-tinta">{c.nome}</h1>
              {c.status === "lead" && <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-alerta">Lead</span>}
              {c.status === "perdido" && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500">Perdido</span>}
              {c.tipo === "pj" && <span className="selo selo-marca">Empresa</span>}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {[c.telefone, c.origem ? `veio por ${c.origem}` : null, `desde ${dataBR(c.criado_em.slice(0, 10))}`].filter(Boolean).join(" · ")}
            </p>
            {enderecoCompleto && (
              <p className="mt-1 text-sm text-slate-600">
                {enderecoCompleto}
                {c.referencia ? ` (${c.referencia})` : ""}
              </p>
            )}
          </div>
          <button onClick={() => setEditar(true)} className="btn-secundario shrink-0 px-2.5" aria-label="Editar">
            <Pencil size={16} />
          </button>
        </div>

        {garantia && (
          <p className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            <ShieldCheck size={16} /> Em garantia até {dataBR(garantia.garantia_ate)} ({garantia.tipo_servico})
          </p>
        )}

        <div className="mt-4 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
          <a
            href={linkWhatsapp(c.telefone, `Olá, ${primeiroNome}! Aqui é da ${MARCA.nome}. `)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secundario"
          >
            <MessageCircle size={16} className="text-positivo" /> WhatsApp
          </a>
          <a href={c.telefone ? `tel:${c.telefone.replace(/\D/g, "")}` : undefined} className="btn-secundario">
            <Phone size={16} className="text-slate-500" /> Ligar
          </a>
          <a
            href={enderecoCompleto ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoCompleto)}` : undefined}
            target="_blank"
            rel="noopener noreferrer"
            className={`btn-secundario ${enderecoCompleto ? "" : "pointer-events-none opacity-50"}`}
          >
            <MapPin size={16} className="text-slate-500" /> Mapa
          </a>
        </div>

        {c.status === "lead" && (
          <button onClick={virarCliente} className="btn-secundario mt-3 w-full justify-center">
            <UserCheck size={16} /> Fechou serviço: virar cliente
          </button>
        )}
        {c.observacao && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{c.observacao}</p>}
      </div>

      {/* Equipamentos */}
      <div className="cartao p-5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-tinta">
            <Snowflake size={16} className="text-slate-400" /> Aparelhos
          </h2>
          <button onClick={() => setEquip("novo")} className="btn-secundario px-3 py-1.5">
            <Plus size={15} /> Adicionar
          </button>
        </div>
        {d.equipamentos.length === 0 ? (
          <Vazio texto="Nenhum aparelho cadastrado. O lembrete de limpeza é criado sozinho quando um serviço for concluído." />
        ) : (
          <ul className="mt-3 space-y-2">
            {d.equipamentos.map((e) => {
              const prox = proximaManutencao(e);
              const vencida = prox && prox <= hoje;
              return (
                <li key={e.id}>
                  <button
                    onClick={() => setEquip(e)}
                    className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${e.ativo ? "border-slate-200" : "border-dashed border-slate-200 opacity-50"}`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-linha text-slate-500">
                      <Snowflake size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-800">{nomeEquipamento(e)}</span>
                      <span className={`flex items-center gap-1 text-xs ${vencida ? "font-semibold text-negativo" : "text-slate-500"}`}>
                        <CalendarClock size={12} />
                        {prox
                          ? `${vencida ? "Manutenção vencida desde" : "Próxima manutenção"} ${dataBR(prox)}`
                          : "Sem data de manutenção"}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Serviços (etapa 2) */}
      <ServicosDoCliente cliente={c} ordens={d.ordens} />

      {/* Contratos */}
      {d.contratos.length > 0 && (
        <div className="cartao p-5">
          <h2 className="text-lg font-semibold text-tinta">Contratos</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {d.contratos.map((k) => (
              <li key={k.id} className="flex justify-between">
                <span className={k.ativo ? "text-slate-800" : "text-slate-400 line-through"}>{k.nome}</span>
                <span className="font-medium">{dinheiro(k.valor_mensal)}/mês</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Contatos pelo site */}
      {d.contatos.length > 0 && (
        <div className="cartao p-5">
          <h2 className="text-lg font-semibold text-tinta">Contatos pelo site</h2>
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {d.contatos.map((k) => (
              <li key={k.id} className="py-2">
                <p className="font-medium text-slate-800">
                  {k.origem}
                  {k.pagina ? ` · página ${k.pagina}` : ""}
                </p>
                <p className="text-xs text-slate-500">
                  {new Date(k.criado_em).toLocaleString("pt-BR")}
                  {k.utm_campaign ? ` · campanha ${k.utm_campaign}` : ""}
                  {k.utm_term ? ` · busca "${k.utm_term}"` : ""}
                  {k.campanha ? ` · ${k.campanha}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {erroAcao && <p className="rounded-lg bg-red-50 p-3 text-sm text-negativo">{erroAcao}</p>}
      <div className="text-center" hidden={!admin}>
        {confirmarExcluir ? (
          <span className="flex flex-wrap items-center gap-2">
            {(d.ordens.length > 0 || d.contratos.length > 0) && (
              <span className="text-xs text-negativo">
                Apaga junto {d.ordens.length} serviço(s), {d.contratos.length} contrato(s), os aparelhos e as entradas deles no Financeiro.
              </span>
            )}
            <button onClick={excluir} className="btn-perigo">
              Confirmar: excluir {c.nome}
            </button>
            <button onClick={() => setConfirmarExcluir(false)} className="text-sm text-slate-500">
              Voltar
            </button>
          </span>
        ) : (
          <button onClick={() => setConfirmarExcluir(true)} className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-negativo">
            <Trash2 size={14} /> Excluir cadastro
          </button>
        )}
      </div>

      {editar && (
        <FormCliente
          cliente={c}
          onFechar={() => setEditar(false)}
          onSalvo={() => {
            setEditar(false);
            recarregar();
          }}
        />
      )}
      {equip && (
        <FormEquipamento
          clienteId={c.id}
          equipamento={equip === "novo" ? null : equip}
          onFechar={() => setEquip(null)}
          onSalvo={() => {
            setEquip(null);
            recarregar();
          }}
        />
      )}
    </div>
  );
}
