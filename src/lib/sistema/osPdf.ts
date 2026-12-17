import { rgbMarca } from "./marca";
// PDF do orçamento e do recibo (gerado no navegador, igual para a equipe e para o cliente).
import { EMPRESA, totalItens, type OrdemPublica } from "./ordens";
import { urlParaDataUrl } from "./imagem";

type RGB = [number, number, number];
const AZUL_ESCURO: RGB = [10, 22, 40];
const AZUL: RGB = rgbMarca();
const VERDE: RGB = [16, 185, 129];
const CINZA: RGB = [100, 116, 139];
const TEXTO: RGB = [15, 23, 42];

const t = (s: string) => s.replace(/[  ]/g, " ").replace(/[–—]/g, "-").replace(/[✓✔]/g, "OK");
const brl = (n: number) => t(n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const dataBR = (iso: string | null) => (iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("pt-BR") : "");
const dataHoraBR = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Araguaina" }) : "";

export async function gerarPdfOrdem(
  o: OrdemPublica,
  modo: "orcamento" | "recibo",
  urlFoto: (id: number) => string,
  salvar = true,
) {
  const { jsPDF } = await import("jspdf");
  const { autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;
  let y = 0;

  // Cabeçalho
  doc.setFillColor(...AZUL_ESCURO);
  doc.rect(0, 0, W, 30, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text("INVERTECH", M, 14);
  doc.setTextColor(...AZUL);
  doc.text("CLIMA", M + doc.getTextWidth("INVERTECH "), 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(220, 228, 240);
  doc.text(t(`${EMPRESA.cidade}  ·  WhatsApp ${EMPRESA.telefone}  ·  ${EMPRESA.site}`), M, 21);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text(modo === "orcamento" ? "ORÇAMENTO" : "RECIBO DE SERVIÇO", W - M, 13, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(t(`Nº ${String(o.numero).padStart(5, "0")}`), W - M, 19, { align: "right" });
  doc.text(
    modo === "orcamento" ? `Emitido em ${dataBR(o.criado_em)}` : `Concluído em ${dataBR(o.concluido_em)}`,
    W - M,
    24,
    { align: "right" },
  );
  y = 38;

  // Cliente e serviço
  const bloco = (titulo: string, linhas: string[], x: number, w: number) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...CINZA);
    doc.text(titulo.toUpperCase(), x, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(...TEXTO);
    let yy = y + 5;
    for (const l of linhas.filter(Boolean)) {
      const partes = doc.splitTextToSize(t(l), w);
      doc.text(partes, x, yy);
      yy += partes.length * 4.6;
    }
    return yy;
  };
  const meio = W / 2 + 2;
  const fimEsq = bloco("Cliente", [o.cliente_nome, o.endereco ?? ""], M, meio - M - 6);
  const fimDir = bloco(
    "Serviço",
    [
      o.tipo_servico,
      o.equipamentos.length ? `Aparelhos: ${o.equipamentos.join("; ")}` : "",
      o.agendado_para && modo === "orcamento" ? `Agendado: ${dataHoraBR(o.agendado_para)}` : "",
      o.tecnico_nome ? `Técnico: ${o.tecnico_nome}` : "",
    ],
    meio,
    W - M - meio,
  );
  y = Math.max(fimEsq, fimDir) + 3;
  if (o.descricao) {
    doc.setFontSize(9.5);
    doc.setTextColor(...TEXTO);
    const partes = doc.splitTextToSize(t(o.descricao), W - 2 * M);
    doc.text(partes, M, y);
    y += partes.length * 4.4 + 2;
  }

  // Itens
  const subtotal = totalItens(o.itens);
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 2, lineColor: [226, 232, 240], textColor: [51, 65, 85] },
    headStyles: { fillColor: AZUL_ESCURO, textColor: 255, fontStyle: "bold" },
    head: [["Descrição", "Qtd", "Valor unit.", "Total"]],
    body: o.itens.map((i) => [t(i.descricao), String(i.qtd).replace(".", ","), brl(i.valor_unit), brl(i.qtd * i.valor_unit)]),
    foot: [
      ...(o.desconto > 0
        ? [
            ["Subtotal", "", "", brl(subtotal)],
            ["Desconto", "", "", `- ${brl(o.desconto)}`],
          ]
        : []),
      ["TOTAL", "", "", brl(o.valor_total)],
    ],
    footStyles: { fillColor: [241, 245, 249], textColor: TEXTO, fontStyle: "bold" },
    columnStyles: { 1: { halign: "center", cellWidth: 16 }, 2: { halign: "right", cellWidth: 30 }, 3: { halign: "right", cellWidth: 32 } },
  });
  // @ts-expect-error lastAutoTable é adicionado pelo plugin
  y = (doc.lastAutoTable?.finalY ?? y) + 8;

  // Materiais: só descrição e quantidade (nada de preço ou custo para o cliente)
  if (o.materiais?.length) {
    doc.setFontSize(10.5);
    doc.setTextColor(...TEXTO);
    if (y + 20 > H - 18) {
      doc.addPage();
      y = 18;
    }
    doc.text(t(modo === "recibo" ? "Materiais utilizados" : "Materiais que serão utilizados (inclusos no valor)"), M, y);
    autoTable(doc, {
      startY: y + 2,
      margin: { left: M, right: M },
      theme: "grid",
      styles: { fontSize: 9, cellPadding: 1.8, lineColor: [226, 232, 240], textColor: [51, 65, 85] },
      headStyles: { fillColor: [241, 245, 249], textColor: TEXTO, fontStyle: "bold" },
      head: [["Material", "Qtd"]],
      body: o.materiais.map((m) => [t(m.nome), `${m.qtd.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} ${t(m.unidade)}`]),
      columnStyles: { 1: { halign: "center", cellWidth: 30 } },
    });
    // @ts-expect-error lastAutoTable é adicionado pelo plugin
    y = (doc.lastAutoTable?.finalY ?? y) + 8;
  }

  const garantirEspaco = (h: number) => {
    if (y + h > H - 18) {
      doc.addPage();
      y = 18;
    }
  };

  if (modo === "orcamento") {
    doc.setFontSize(9.5);
    doc.setTextColor(...TEXTO);
    const linhas = [
      `Validade do orçamento: ${o.validade_dias} dias.`,
      o.garantia_dias > 0 ? `Garantia do serviço: ${o.garantia_dias} dias após a conclusão.` : "",
      o.observacao_cliente ?? "",
      o.aprovado_em ? `Aprovado por ${o.aprovado_por_nome ?? "cliente"} em ${dataHoraBR(o.aprovado_em)}.` : "",
    ].filter(Boolean);
    for (const l of linhas) {
      const p = doc.splitTextToSize(t(l), W - 2 * M);
      garantirEspaco(p.length * 5);
      doc.text(p, M, y);
      y += p.length * 4.6 + 1;
    }
  } else {
    // Declaração de recebimento
    garantirEspaco(30);
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(...VERDE);
    const texto = t(
      o.valor_total > 0
        ? `Recebemos de ${o.cliente_nome} a quantia de ${brl(o.valor_total)}${o.forma_pagamento ? ` (${o.forma_pagamento})` : ""}, ` +
            `referente ao serviço de ${o.tipo_servico}${o.pago_em ? `, pago em ${dataBR(o.pago_em)}` : ""}.`
        : `Declaramos que foi realizado para ${o.cliente_nome} o serviço de ${o.tipo_servico} em ${dataBR(o.concluido_em)}, sem custo adicional.`,
    );
    const p = doc.splitTextToSize(texto, W - 2 * M - 8);
    const hBox = p.length * 4.8 + 8 + (o.garantia_ate ? 5 : 0);
    doc.roundedRect(M, y, W - 2 * M, hBox, 2, 2, "FD");
    doc.setFontSize(10);
    doc.setTextColor(...TEXTO);
    doc.text(p, M + 4, y + 6);
    if (o.garantia_ate) {
      doc.setFont("helvetica", "bold");
      doc.setTextColor(5, 150, 105);
      doc.text(t(`Garantia até ${dataBR(o.garantia_ate)}`), M + 4, y + 6 + p.length * 4.8 + 1);
      doc.setFont("helvetica", "normal");
    }
    y += hBox + 7;

    // O que foi feito
    const feitos = o.checklist.filter((c) => c.feito).map((c) => c.item);
    if (feitos.length) {
      garantirEspaco(10 + feitos.length * 4.5);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text(t("Serviço realizado"), M, y);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      y += 5;
      const col = Math.ceil(feitos.length / 2);
      feitos.forEach((f, i) => {
        const x = i < col ? M : meio;
        const yy = y + (i % col) * 4.6;
        doc.setTextColor(...VERDE);
        doc.text("OK", x, yy);
        doc.setTextColor(...TEXTO);
        doc.text(t(f), x + 7, yy);
      });
      y += col * 4.6 + 4;
    }
    if (o.observacao_cliente) {
      const p2 = doc.splitTextToSize(t(o.observacao_cliente), W - 2 * M);
      garantirEspaco(p2.length * 5);
      doc.setFontSize(9);
      doc.text(p2, M, y);
      y += p2.length * 4.4 + 3;
    }
  }

  // Fotos (até 4)
  const fotos = [...o.fotos.filter((f) => f.etapa === "antes").slice(0, 2), ...o.fotos.filter((f) => f.etapa === "depois").slice(0, 2)];
  if (fotos.length && modo === "recibo") {
    const imgs = await Promise.all(fotos.map((f) => urlParaDataUrl(urlFoto(f.id))));
    const larg = (W - 2 * M - 9) / 4;
    const alt = larg * 0.75;
    garantirEspaco(alt + 12);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...TEXTO);
    doc.text("Fotos", M, y);
    y += 3;
    imgs.forEach((img, i) => {
      if (!img) return;
      const x = M + i * (larg + 3);
      try {
        doc.addImage(img, "JPEG", x, y, larg, alt, undefined, "FAST");
      } catch {}
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(...CINZA);
      doc.text(fotos[i].etapa === "antes" ? "Antes" : "Depois", x, y + alt + 3.5);
    });
    y += alt + 9;
  }

  // Assinatura
  if (modo === "recibo") {
    garantirEspaco(40);
    const xA = W / 2 - 40;
    if (o.recibo_assinatura) {
      try {
        doc.addImage(o.recibo_assinatura, "PNG", xA + 5, y, 70, 23);
      } catch {}
    }
    y += 25;
    doc.setDrawColor(...CINZA);
    doc.line(xA, y, xA + 80, y);
    doc.setFontSize(8.5);
    doc.setTextColor(...TEXTO);
    doc.text(t(o.recibo_assinado_por ?? o.cliente_nome), W / 2, y + 4.5, { align: "center" });
    doc.setTextColor(...CINZA);
    doc.text(
      o.recibo_assinado_em
        ? t(`Assinado eletronicamente em ${dataHoraBR(o.recibo_assinado_em)}`)
        : "Assinatura do cliente",
      W / 2,
      y + 9,
      { align: "center" },
    );
  }

  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(...CINZA);
    doc.text(t(`${EMPRESA.nome} · ${EMPRESA.telefone} · ${EMPRESA.site}`), M, H - 8);
    if (n > 1) doc.text(`${i}/${n}`, W - M, H - 8, { align: "right" });
  }

  const nome = `${modo === "orcamento" ? "orcamento" : "recibo"}-${String(o.numero).padStart(5, "0")}.pdf`;
  if (salvar) doc.save(nome);
  return { blob: doc.output("blob"), nome };
}
