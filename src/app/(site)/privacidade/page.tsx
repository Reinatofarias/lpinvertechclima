import type { Metadata } from "next";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import { COMPANY_LOCATION, COMPANY_NAME, PHONE_DISPLAY, WHATSAPP_NUMBER } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Política de Privacidade | Invertech Clima",
  description: "Quais dados a Invertech Clima coleta neste site, para que usa, com quem compartilha e como pedir a exclusão.",
  alternates: { canonical: "https://invertechpalmas.com.br/privacidade" },
};

const SECOES: Array<{ titulo: string; texto?: string; itens?: string[] }> = [
  {
    titulo: "Quais dados coletamos",
    itens: [
      "Nome e WhatsApp, quando você preenche o formulário para falar conosco.",
      "Endereço, aparelhos, fotos e histórico dos serviços, quando você pede um orçamento ou contrata um serviço.",
      "Dados de navegação: páginas visitadas, cliques, tipo de aparelho e a origem da visita, incluindo o código do anúncio em que você clicou.",
    ],
  },
  {
    titulo: "Para que usamos",
    itens: [
      "Responder seu contato, fazer orçamentos, agendar e prestar o serviço.",
      "Emitir recibos, cuidar da garantia e lembrar você da próxima manutenção.",
      "Entender quais anúncios e páginas trazem clientes e melhorar nossa divulgação.",
    ],
  },
  {
    titulo: "Com quem compartilhamos",
    texto: "Não vendemos seus dados. Eles passam por empresas que nos ajudam a atender e a medir a divulgação:",
    itens: [
      "Google (Google Ads e Gerenciador de Tags): medição dos anúncios. Informamos ao Google que um clique virou contato ou serviço, com a data e o valor. Seu telefone também pode ser usado para confirmar que o contato veio de um anúncio.",
      "WhatsApp: a conversa que você inicia conosco.",
      "Fornecedores de hospedagem, planilhas, automação e análise de visitas, que guardam ou processam os dados para nós.",
      "Autoridades, quando a lei obrigar.",
    ],
  },
  {
    titulo: "Cookies e tecnologias parecidas",
    texto:
      "Usamos cookies e o armazenamento do navegador para lembrar que você já falou conosco e para medir visitas e anúncios. Você pode apagar ou bloquear os cookies nas configurações do navegador. O site continua funcionando.",
  },
  {
    titulo: "Por quanto tempo guardamos",
    texto:
      "Pelo tempo necessário para atender você, cumprir a garantia e as obrigações legais. Depois disso, ou quando você pedir, apagamos o que não formos obrigados a manter.",
  },
  {
    titulo: "Seus direitos",
    texto:
      "Pela Lei Geral de Proteção de Dados (LGPD), você pode pedir para ver, corrigir ou apagar seus dados, saber com quem foram compartilhados e se opor ao uso para medir anúncios.",
  },
];

export default function PrivacidadePage() {
  const contato = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Olá! Tenho um pedido sobre os meus dados pessoais.")}`;
  return (
    <>
      <Navbar />
      <main className="flex-1 bg-white pt-28 pb-16 md:pt-36">
        <article className="mx-auto max-w-3xl px-4 font-inter text-slate-600 sm:px-6">
          <h1 className="font-outfit text-3xl font-bold text-[#0C2D6B] md:text-4xl">Política de Privacidade</h1>
          <p className="mt-3 text-sm text-slate-500">Atualizada em 27 de dezembro de 2026.</p>
          <p className="mt-6 leading-relaxed">
            Esta página explica como a {COMPANY_NAME} ({COMPANY_LOCATION}) trata os dados de quem visita este site ou contrata nossos serviços.
          </p>
          {SECOES.map((s) => (
            <section key={s.titulo} className="mt-8">
              <h2 className="font-outfit text-xl font-bold text-[#0C2D6B]">{s.titulo}</h2>
              {s.texto && <p className="mt-3 leading-relaxed">{s.texto}</p>}
              {s.itens && (
                <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed">
                  {s.itens.map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
          <section className="mt-8">
            <h2 className="font-outfit text-xl font-bold text-[#0C2D6B]">Fale conosco sobre seus dados</h2>
            <p className="mt-3 leading-relaxed">
              Mande uma mensagem para o WhatsApp{" "}
              <a href={contato} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-700 underline">
                {PHONE_DISPLAY}
              </a>
              .
            </p>
          </section>
        </article>
      </main>
      <Footer />
    </>
  );
}
