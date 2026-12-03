import Logo from "@/components/ui/Logo";
import { MARCA, iniciaisMarca } from "@/lib/sistema/marca";

// Logo da empresa (white label): o desenho da Invertech, uma imagem configurada ou o nome.
export default function MarcaLogo({ escuro = false, altura = 32 }: { escuro?: boolean; altura?: number }) {
  if (MARCA.logo === "invertech") return <Logo isDarkBg={escuro} width={Math.round(altura * 3.6)} height={altura} />;
  if (MARCA.logo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={MARCA.logo} alt={MARCA.nome} style={{ height: altura, width: "auto" }} />;
  }
  return (
    <span className="flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-marca text-sm font-semibold text-white">{iniciaisMarca()}</span>
      <span className={`text-base font-semibold ${escuro ? "text-white" : "text-tinta"}`}>{MARCA.nomeCurto}</span>
    </span>
  );
}
