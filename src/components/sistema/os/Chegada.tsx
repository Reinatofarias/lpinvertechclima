"use client";

import { useEffect, useState } from "react";
import { Loader2, MapPin, MessageCircle, Navigation } from "lucide-react";
import { linkWhatsapp } from "@/lib/sistema/clientes";
import { fraseTecnicos } from "@/lib/sistema/tecnicos";
import { MARCA } from "@/lib/sistema/marca";
import { api } from "../financeiro/comum";

// "A caminho" e "Cheguei": registra hora e localização do técnico e deixa a mensagem pronta para o cliente.

interface Registro {
  id: number;
  tipo: "a_caminho" | "chegou" | "saiu";
  lat: number | null;
  lng: number | null;
  precisao: number | null;
  usuario: string | null;
  criado_em: string;
}

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

function localizacao(): Promise<{ lat: number; lng: number; precisao: number } | null> {
  if (!("geolocation" in navigator)) return Promise.resolve(null);
  return new Promise((ok) =>
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude, precisao: Math.round(p.coords.accuracy) }),
      () => ok(null),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    ),
  );
}

export default function Chegada({
  ordemId,
  cliente,
  telefone,
  tecnicos,
  servico,
  onMudou,
}: {
  ordemId: number;
  cliente: string;
  telefone: string | null;
  tecnicos: string[];
  servico: string;
  onMudou: () => void;
}) {
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [ocupado, setOcupado] = useState<null | "a_caminho" | "chegou">(null);
  const [pronto, setPronto] = useState<null | { tipo: "a_caminho" | "chegou"; semGps: boolean }>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    api<{ registros: Registro[] }>(`/api/sis/ordens/${ordemId}/checkin`).then((j) => setRegistros(j.registros));
  }, [ordemId]);

  const primeiro = cliente.split(" ")[0];
  const varios = tecnicos.length > 1;
  const quem = tecnicos.length ? fraseTecnicos(tecnicos) : "o nosso técnico";
  const mensagem = (tipo: "a_caminho" | "chegou") =>
    tipo === "a_caminho"
      ? `Olá, ${primeiro}! Aqui é da ${MARCA.nome}. ${quem.charAt(0).toUpperCase() + quem.slice(1)} ${varios ? "estão" : "está"} a caminho para o serviço de ${servico.toLowerCase()} e ${varios ? "chegam" : "chega"} em breve.`
      : `Olá, ${primeiro}! ${quem.charAt(0).toUpperCase() + quem.slice(1)} da ${MARCA.nome} ${varios ? "chegaram" : "chegou"} ao local. Por favor, abra a porta para ${varios ? "eles" : "ele"}. Obrigado!`;

  async function marcar(tipo: "a_caminho" | "chegou") {
    setOcupado(tipo);
    setErro("");
    setPronto(null);
    try {
      const pos = await localizacao();
      const j = await api<{ registro: Registro }>(`/api/sis/ordens/${ordemId}/checkin`, {
        method: "POST",
        body: JSON.stringify({ tipo, ...(pos ?? {}) }),
      });
      setRegistros((r) => [...r, j.registro]);
      setPronto({ tipo, semGps: !pos });
      if (tipo === "chegou") onMudou();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível registrar.");
    } finally {
      setOcupado(null);
    }
  }

  const chegou = registros.some((r) => r.tipo === "chegou");

  return (
    <div className="cartao space-y-3 p-4 sm:p-5">
      <div>
        <h2 className="text-[15px] font-semibold">Deslocamento</h2>
        <p className="text-xs text-slate-500">Registra a hora e o local, e deixa o aviso pronto para o cliente no WhatsApp.</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => marcar("a_caminho")} disabled={ocupado !== null} className="btn-secundario min-h-12">
          {ocupado === "a_caminho" ? <Loader2 size={16} className="animate-spin" /> : <Navigation size={16} className="text-marca" />} Estou a caminho
        </button>
        <button onClick={() => marcar("chegou")} disabled={ocupado !== null} className={`min-h-12 ${chegou ? "btn-secundario" : "btn-primario"}`}>
          {ocupado === "chegou" ? <Loader2 size={16} className="animate-spin" /> : <MapPin size={16} />} Cheguei
        </button>
      </div>

      {pronto && (
        <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
          <p className="text-sm text-tinta">
            {pronto.tipo === "chegou" ? "Chegada registrada" : "Saída registrada"} às {hora(new Date().toISOString())}.
            {pronto.semGps && " Sem localização: o celular não liberou o GPS."}
          </p>
          {telefone ? (
            <a
              href={linkWhatsapp(telefone, mensagem(pronto.tipo))}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setPronto(null)}
              className="btn-primario w-full"
            >
              <MessageCircle size={16} /> {pronto.tipo === "chegou" ? "Avisar o cliente que chegou" : "Avisar o cliente que está a caminho"}
            </a>
          ) : (
            <p className="text-xs text-slate-500">O cliente não tem telefone cadastrado.</p>
          )}
        </div>
      )}
      {erro && <p className="text-sm text-negativo">{erro}</p>}

      {registros.length > 0 && (
        <ul className="space-y-1.5 border-t border-linha pt-3 text-sm">
          {registros.map((r) => (
            <li key={r.id} className="flex items-center gap-2">
              <span className="valor w-12 shrink-0 font-medium text-tinta">{hora(r.criado_em)}</span>
              <span className="min-w-0 flex-1 truncate text-slate-600">
                {r.tipo === "chegou" ? "Chegou" : r.tipo === "a_caminho" ? "Saiu para o cliente" : "Saiu do local"} · {r.usuario ?? "—"}
              </span>
              {r.lat !== null && r.lng !== null ? (
                <a
                  href={`https://www.google.com/maps?q=${r.lat},${r.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link shrink-0 text-xs"
                  title={r.precisao ? `Precisão de ${r.precisao} m` : undefined}
                >
                  Ver no mapa
                </a>
              ) : (
                <span className="shrink-0 text-xs text-slate-400">sem GPS</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
