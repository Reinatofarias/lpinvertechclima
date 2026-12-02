// Reduz a foto da câmera antes de enviar (economiza internet e espaço no banco).
export async function reduzirImagem(arquivo: File, max = 1280, qualidade = 0.72): Promise<string> {
  const bmp = await createImageBitmap(arquivo).catch(async () => {
    // Safari antigo: carrega por <img>
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    await new Promise((ok, erro) => {
      img.onload = ok;
      img.onerror = erro;
      img.src = url;
    });
    return img;
  });
  const w = "width" in bmp ? bmp.width : 0;
  const h = "height" in bmp ? bmp.height : 0;
  const escala = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * escala);
  c.height = Math.round(h * escala);
  c.getContext("2d")!.drawImage(bmp as CanvasImageSource, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", qualidade);
}

/** Baixa uma imagem do próprio site como data URL (para o PDF). */
export async function urlParaDataUrl(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { cache: "force-cache" });
    if (!r.ok) return null;
    const b = await r.blob();
    return await new Promise((ok) => {
      const fr = new FileReader();
      fr.onload = () => ok(String(fr.result));
      fr.onerror = () => ok(null);
      fr.readAsDataURL(b);
    });
  } catch {
    return null;
  }
}
