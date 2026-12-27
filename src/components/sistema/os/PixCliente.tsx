"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import type { PixPublico } from "@/lib/sistema/pix";

/** Pix com QR Code e copia e cola, na página do cliente. */
export default function PixCliente({ pix, valor }: { pix: PixPublico; valor: string }) {
  const [qr, setQr] = useState("");
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    let ativo = true;
    import("qrcode")
      .then((m) => m.toDataURL(pix.copia, { margin: 1, width: 440 }))
      .then((u) => ativo && setQr(u))
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [pix.copia]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(pix.copia);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {}
  }

  return (
    <div className="mt-4 space-y-3">
      {qr && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={qr} alt={`QR Code do Pix de ${valor}`} className="mx-auto h-52 w-52 rounded-lg border border-linha" />
      )}
      <p className="text-sm text-slate-600">
        {valor} para <b className="text-tinta">{pix.nome}</b>
        <span className="block break-all text-xs text-slate-500">Chave: {pix.chave}</span>
      </p>
      <button onClick={copiar} className="btn-primario min-h-12 w-full text-base">
        {copiado ? <Check size={18} /> : <Copy size={18} />} {copiado ? "Código copiado" : "Copiar código Pix"}
      </button>
      <p className="break-all rounded-lg bg-slate-50 p-2 text-left text-[11px] text-slate-500">{pix.copia}</p>
      <p className="text-xs text-slate-500">No app do banco, escolha Pix copia e cola. Confira o nome de quem recebe antes de pagar.</p>
    </div>
  );
}
