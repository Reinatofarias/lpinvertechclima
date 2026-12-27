"use client";

import { useEffect, useState } from "react";
import { Check, QrCode } from "lucide-react";
import { MARCA } from "@/lib/sistema/marca";
import { TIPOS_CHAVE, normalizarChave } from "@/lib/sistema/pix";
import { api } from "../financeiro/comum";
import { Painel } from "../ui";

/** Chave Pix que aparece para o cliente pagar pelo link do serviço. */
export default function AjustesPix() {
  const [f, setF] = useState({ tipo: "cnpj", chave: "", nome: "" });
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);

  useEffect(() => {
    api<{ valores: Record<string, string> }>("/api/sis/config").then((j) =>
      setF({ tipo: j.valores.pix_tipo || "cnpj", chave: j.valores.chave_pix ?? "", nome: j.valores.pix_nome ?? "" }),
    );
  }, []);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (f.chave.trim() && !normalizarChave(f.tipo, f.chave)) {
      return setMsg({ ok: false, texto: "Essa chave não combina com o tipo escolhido. Confira os números." });
    }
    try {
      for (const [chave, valor] of [["pix_tipo", f.tipo], ["pix_nome", f.nome.trim()], ["chave_pix", f.chave.trim()]]) {
        await api("/api/sis/config", { method: "PUT", body: JSON.stringify({ chave, valor }) });
      }
      setMsg({ ok: true, texto: f.chave.trim() ? "Salvo. O Pix já aparece para o cliente nos serviços a pagar." : "Salvo. O Pix não aparece para o cliente." });
    } catch (er) {
      setMsg({ ok: false, texto: er instanceof Error ? er.message : "Erro ao salvar." });
    }
  }

  return (
    <Painel titulo="Pix para o cliente pagar" icone={QrCode}>
      <p className="text-sm text-slate-500">
        Aparece no link do cliente, com QR Code e o valor já preenchido, enquanto o serviço estiver em aberto. O pagamento continua sendo confirmado por você.
      </p>
      <form onSubmit={salvar} className="mt-3 space-y-3">
        <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
          <label>
            <span className="rotulo">Tipo da chave</span>
            <select className="campo" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
              {TIPOS_CHAVE.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="rotulo">Chave Pix</span>
            <input className="campo" value={f.chave} onChange={(e) => setF({ ...f, chave: e.target.value })} autoCapitalize="none" />
          </label>
        </div>
        <label className="block">
          <span className="rotulo">Nome de quem recebe (como está no banco)</span>
          <input className="campo" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder={MARCA.nome} />
        </label>
        <button className="btn-secundario">
          <Check size={15} /> Salvar Pix
        </button>
        {msg && <p className={`text-sm ${msg.ok ? "text-positivo" : "text-negativo"}`}>{msg.texto}</p>}
      </form>
    </Painel>
  );
}
