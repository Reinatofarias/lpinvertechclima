"use client";

import { useEffect, useState } from "react";
import { Loader2, UserPlus } from "lucide-react";
import { dinheiro, hojeISO, mascaraDeNumero, mascaraValor, rotuloMesLongo, valorDaMascara } from "@/lib/sistema/formato";
import { Carregando, Chip, Modal, api } from "../financeiro/comum";
import { Painel } from "../ui";

interface Funcionario {
  id: number;
  nome: string;
  ativo: boolean;
  tecnico: boolean;
  cargo: string | null;
  /** Técnico: % sobre os serviços que ele faz. */
  comissao_pct: number;
  salario: number;
  /** Outros cargos: % sobre todos os serviços concluídos. */
  comissao_geral_pct: number;
  desde: string | null;
  /** Gastos pessoais no Financeiro contam como dinheiro já recebido. */
  gastos_retirada: boolean;
}

const CARGOS = ["Administrativo", "Atendimento", "Vendas", "Financeiro", "Auxiliar"];
const porcento = (n: number) => `${String(n).replace(".", ",")}%`;

function resumo(f: Funcionario) {
  const partes = [
    f.salario > 0 && `Salário de ${dinheiro(f.salario)}`,
    f.tecnico && f.comissao_pct > 0 && `${porcento(f.comissao_pct)} dos serviços que faz`,
    !f.tecnico && f.comissao_geral_pct > 0 && `${porcento(f.comissao_geral_pct)} de todos os serviços`,
  ].filter(Boolean);
  if (!partes.length) return "Sem salário nem comissão";
  const futuro = f.desde && f.desde > hojeISO().slice(0, 7) ? ` (a partir de ${rotuloMesLongo(f.desde)})` : "";
  return partes.join(" + ") + futuro;
}

/** Funcionários: cargo, salário fixo e comissão. */
export default function EquipePagamento({ onMudou }: { onMudou: () => void }) {
  const [equipe, setEquipe] = useState<Funcionario[] | null>(null);
  const [rodada, setRodada] = useState(0);
  const [form, setForm] = useState<null | "novo" | Funcionario>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    api<{ equipe: Funcionario[] }>("/api/sis/equipe")
      .then((j) => setEquipe(j.equipe))
      .catch(() => setErro(true));
  }, [rodada]);

  const grupos: Array<[string, Funcionario[]]> = [
    ["Técnicos", (equipe ?? []).filter((f) => f.tecnico)],
    ["Administrativo e outros", (equipe ?? []).filter((f) => !f.tecnico)],
  ];

  return (
    <Painel
      titulo="Equipe"
      descricao="Cargo, salário fixo e comissão de cada pessoa. Quanto falta pagar, os vales e os pagamentos ficam em Resultados."
      acao={
        <button onClick={() => setForm("novo")} className="btn-primario min-h-9">
          <UserPlus size={16} /> Novo funcionário
        </button>
      }
      semPadding
    >
      {erro ? (
        <p className="p-5 text-sm text-negativo">Não foi possível carregar a equipe. Atualize a página.</p>
      ) : !equipe ? (
        <Carregando />
      ) : (
        grupos
          .filter(([, l]) => l.length)
          .map(([titulo, lista]) => (
            <section key={titulo}>
              <h3 className="border-b border-linha bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-500 sm:px-5">{titulo}</h3>
              <ul>
                {lista.map((f) => (
                  <li key={f.id} className={`linha-lista ${f.ativo ? "" : "opacity-60"}`}>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-tinta">
                        {f.nome}
                        {f.cargo && <span className="font-normal text-slate-500"> · {f.cargo}</span>}
                      </p>
                      <p className="text-xs text-slate-500">{resumo(f)}</p>
                    </div>
                    {!f.ativo && <span className="selo selo-neutro">Desativado</span>}
                    <button onClick={() => setForm(f)} className="btn-fantasma min-h-9 px-2.5 text-sm">
                      Editar
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
      )}
      {form && (
        <FormFuncionario
          funcionario={form === "novo" ? null : form}
          onFechar={() => setForm(null)}
          onSalvo={() => {
            setForm(null);
            setRodada((r) => r + 1);
            onMudou();
          }}
        />
      )}
    </Painel>
  );
}

function FormFuncionario({ funcionario: f, onFechar, onSalvo }: { funcionario: Funcionario | null; onFechar: () => void; onSalvo: () => void }) {
  const mesAtual = hojeISO().slice(0, 7);
  const [nome, setNome] = useState(f?.nome ?? "");
  const [cargo, setCargo] = useState(f?.cargo ?? "");
  const [tecnico, setTecnico] = useState(f?.tecnico ?? false);
  const [salario, setSalario] = useState(mascaraDeNumero(f?.salario ?? 0));
  const [pct, setPct] = useState(String((f?.tecnico ? f.comissao_pct : f?.comissao_geral_pct) || "").replace(".", ","));
  const [desde, setDesde] = useState(f?.desde && f.desde > mesAtual ? f.desde : mesAtual);
  const [retirada, setRetirada] = useState(f?.gastos_retirada ?? false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  async function executar(acao: () => Promise<void>) {
    setErro("");
    setSalvando(true);
    try {
      await acao();
      onSalvo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao salvar.");
      setSalvando(false);
    }
  }

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const p = pct.trim() ? Number(pct.trim().replace(",", ".")) : 0;
    if (!(p >= 0 && p <= 100)) return setErro("Digite uma porcentagem de 0 a 100.");
    const valor = valorDaMascara(salario);
    const geral = tecnico ? 0 : p;
    // só mexe no histórico de pagamento quando algo do pagamento mudou
    const mudou = valor !== (f?.salario ?? 0) || geral !== (f?.comissao_geral_pct ?? 0) || (f?.desde ? desde !== f.desde && desde !== mesAtual : false);
    executar(async () => {
      let id = f?.id;
      if (!id) id = (await api<{ id: number }>("/api/fin/cadastros", { method: "POST", body: JSON.stringify({ entidade: "pessoa", nome }) })).id;
      else if (nome.trim() !== f!.nome) await api("/api/fin/cadastros", { method: "PATCH", body: JSON.stringify({ entidade: "pessoa", id, nome }) });
      await api("/api/sis/equipe", {
        method: "PATCH",
        body: JSON.stringify({
          id,
          cargo,
          tecnico,
          gastos_retirada: retirada,
          ...(tecnico ? { comissao_pct: p } : {}),
          ...(mudou ? { remuneracao: { salario: valor, comissao_geral_pct: geral, desde } } : {}),
        }),
      });
    });
  }

  return (
    <Modal titulo={f ? f.nome : "Novo funcionário"} onFechar={onFechar} largura="max-w-md">
      <form onSubmit={salvar} className="space-y-4">
        <label className="block">
          <span className="rotulo">Nome</span>
          <input className="campo" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} required autoFocus={!f} />
        </label>
        <div>
          <span className="rotulo">O que faz</span>
          <div className="flex flex-wrap gap-2">
            <Chip ativo={tecnico} onClick={() => setTecnico(true)}>
              Técnico, faz serviços
            </Chip>
            <Chip ativo={!tecnico} onClick={() => setTecnico(false)}>
              Administrativo ou outro
            </Chip>
          </div>
        </div>
        <label className="block">
          <span className="rotulo">Cargo</span>
          <input
            className="campo"
            list="cargos"
            value={cargo}
            onChange={(e) => setCargo(e.target.value)}
            placeholder={tecnico ? "Ex.: Técnico" : "Ex.: Administrativo"}
            maxLength={60}
          />
          <datalist id="cargos">
            {CARGOS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="rotulo">Salário fixo por mês</span>
            <input className="campo" inputMode="numeric" placeholder="0,00" value={salario} onChange={(e) => setSalario(mascaraValor(e.target.value))} />
          </label>
          <label className="block">
            <span className="rotulo">Comissão (%)</span>
            <input className="campo" inputMode="decimal" placeholder="0" value={pct} onChange={(e) => setPct(e.target.value)} />
          </label>
        </div>
        <p className="text-xs text-slate-500">
          {tecnico
            ? "A comissão do técnico é sobre os serviços em que ele está. Mudar aqui vale para os próximos; para refazer os já concluídos, use Resultados."
            : "A comissão é sobre o valor de todos os serviços concluídos da empresa. Pode usar só o salário, só a comissão ou os dois."}
        </p>
        <label className="block">
          <span className="rotulo">{tecnico ? "Salário vale a partir de" : "Vale a partir de"}</span>
          <input type="month" className="campo" value={desde} onChange={(e) => setDesde(e.target.value)} required />
          <span className="ajuda">Os meses anteriores continuam como estavam.</span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={retirada} onChange={(e) => setRetirada(e.target.checked)} />
          <span>
            Gastos pessoais contam como retirada
            <span className="block text-xs text-slate-500">O que está no Financeiro como gasto pessoal dessa pessoa é descontado do que falta pagar.</span>
          </span>
        </label>
        {erro && <p className="text-sm text-negativo">{erro}</p>}
        <button disabled={salvando} className="btn-primario min-h-12 w-full">
          {salvando && <Loader2 size={16} className="animate-spin" />} {f ? "Salvar" : "Cadastrar"}
        </button>
        {f && (
          <button
            type="button"
            disabled={salvando}
            onClick={() =>
              executar(async () => {
                await api("/api/fin/cadastros", { method: "PATCH", body: JSON.stringify({ entidade: "pessoa", id: f.id, ativo: !f.ativo }) });
              })
            }
            className="btn-fantasma w-full text-sm"
          >
            {f.ativo ? "Desativar (o salário para no mês que vem)" : "Reativar"}
          </button>
        )}
      </form>
    </Modal>
  );
}
