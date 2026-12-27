"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Megaphone } from "lucide-react";
import { api } from "../financeiro/comum";
import { Painel } from "../ui";

interface Dados {
  caminhos: { qualificado: string; fechado: string };
  usuario: string;
  senha: string | null;
  conversoes: { qualificado: string; fechado: string };
  qualificados: number;
  fechados: number;
}

/** Endereço que o Google Ads busca todo dia para saber quais cliques viraram serviço. */
export default function AjustesGoogleAds() {
  const [d, setD] = useState<Dados | null>(null);
  const [copiado, setCopiado] = useState("");
  const carregar = useCallback(() => api<Dados>("/api/sis/google-ads").then(setD).catch(() => {}), []);
  useEffect(() => {
    carregar();
  }, [carregar]);

  async function ligar(l: boolean) {
    await api("/api/sis/google-ads", { method: "POST", body: JSON.stringify({ ligar: l }) });
    carregar();
  }
  if (!d) return null;
  const linhas: Array<[string, string]> = [
    ["URL qualificado", `${window.location.origin}${d.caminhos.qualificado}`],
    ["URL fechado", `${window.location.origin}${d.caminhos.fechado}`],
    ["Usuário", d.usuario],
    ["Senha", d.senha ?? ""],
  ];

  return (
    <Painel titulo="Avisar o Google Ads o que virou serviço" icone={Megaphone}>
      <p className="text-sm text-slate-500">
        O Google busca aqui, todo dia, quais cliques em anúncio viraram lead qualificado e serviço fechado. Vai só o código do clique, a data e o valor,
        sem nome nem telefone.
      </p>
      <p className="mt-2 text-sm text-slate-700">
        Prontos para enviar (últimos 90 dias): <b>{d.qualificados}</b> qualificados e <b>{d.fechados}</b> fechados.
      </p>
      {d.senha ? (
        <>
          <dl className="mt-3 space-y-2 text-sm">
            {linhas.map(([n, v]) => (
              <div key={n} className="flex items-center gap-2">
                <dt className="w-28 shrink-0 text-xs text-slate-500">{n}</dt>
                <dd className="min-w-0 flex-1 truncate font-medium text-tinta">{v}</dd>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(v);
                    setCopiado(n);
                  }}
                  className="btn-fantasma min-h-9 px-2 text-xs"
                  aria-label={`Copiar ${n}`}
                >
                  <Copy size={14} /> {copiado === n ? "Copiado" : "Copiar"}
                </button>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-slate-500">
            No Google Ads, em Ferramentas › Central de dados, conecte HTTPS a cada conversão: &ldquo;{d.conversoes.qualificado}&rdquo; e &ldquo;{d.conversoes.fechado}&rdquo;, cada uma com o endereço dela.
          </p>
          <button onClick={() => ligar(false)} className="btn-fantasma mt-2 px-0 text-sm text-negativo">
            Desligar
          </button>
        </>
      ) : (
        <button onClick={() => ligar(true)} className="btn-secundario mt-3">
          Gerar endereço e senha
        </button>
      )}
    </Painel>
  );
}
