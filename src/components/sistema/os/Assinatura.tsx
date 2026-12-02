"use client";

import { useEffect, useRef, useState } from "react";
import { Eraser } from "lucide-react";

/** Quadro para assinar com o dedo (ou mouse). Devolve um PNG em base64. */
export default function Assinatura({ onChange }: { onChange: (dataUrl: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const desenhando = useRef(false);
  const ultimo = useRef<{ x: number; y: number } | null>(null);
  const [vazio, setVazio] = useState(true);

  useEffect(() => {
    const c = ref.current!;
    const ajustar = () => {
      const r = c.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      const ctx = c.getContext("2d")!;
      ctx.scale(dpr, dpr);
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0f172a";
    };
    ajustar();
  }, []);

  const ponto = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function inicio(e: React.PointerEvent) {
    e.preventDefault();
    ref.current!.setPointerCapture(e.pointerId);
    desenhando.current = true;
    ultimo.current = ponto(e);
  }
  function mover(e: React.PointerEvent) {
    if (!desenhando.current) return;
    const p = ponto(e);
    const ctx = ref.current!.getContext("2d")!;
    ctx.beginPath();
    ctx.moveTo(ultimo.current!.x, ultimo.current!.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ultimo.current = p;
    if (vazio) setVazio(false);
  }
  function fim() {
    if (!desenhando.current) return;
    desenhando.current = false;
    if (!vazio) onChange(ref.current!.toDataURL("image/png"));
  }
  function limpar() {
    const c = ref.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setVazio(true);
    onChange(null);
  }

  return (
    <div>
      <div className="relative rounded-xl border-2 border-dashed border-slate-300 bg-white">
        <canvas
          ref={ref}
          className="block h-44 w-full touch-none"
          onPointerDown={inicio}
          onPointerMove={mover}
          onPointerUp={fim}
          onPointerLeave={fim}
          onPointerCancel={fim}
        />
        {vazio && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-400">
            Assine aqui com o dedo
          </span>
        )}
        <span className="pointer-events-none absolute bottom-8 left-6 right-6 border-b border-slate-300" />
      </div>
      <button type="button" onClick={limpar} className="mt-2 inline-flex items-center gap-1 text-sm text-slate-500">
        <Eraser size={14} /> Limpar
      </button>
    </div>
  );
}
