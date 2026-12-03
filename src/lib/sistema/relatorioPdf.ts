// Gera o relatório financeiro em PDF no navegador (jsPDF + autoTable).
import { MARCA, rgbMarca } from "./marca";
import { nomeCentro, nomeDono, type Caixinha, type Lancamento } from "./tipos";
import { agrupar, dataBR, dinheiro, porCategoria, porMes, rotuloMes, totais } from "./formato";

export interface OpcoesRelatorio {
  de: string;
  ate: string;
  filtro: string; // ex.: "Empresa + pessoal"
  lancamentos: Lancamento[];
  incluirLista: boolean;
  caixinhas?: Caixinha[];
}

type RGB = [number, number, number];
const AZUL_ESCURO: RGB = [10, 22, 40];
const AZUL: RGB = rgbMarca();
const VERDE: RGB = [16, 185, 129];
const VERMELHO: RGB = [239, 68, 68];
const CINZA: RGB = [100, 116, 139];
const AMBAR: RGB = [180, 83, 9];

// As fontes padrão do PDF não têm alguns caracteres (travessão, espaço fino).
const t = (s: string) => s.replace(/[  ]/g, " ").replace(/[–—]/g, "-");
const brl = (n: number) => t(dinheiro(n));

export async function gerarRelatorioPdf(o: OpcoesRelatorio) {
  const { jsPDF } = await import("jspdf");
  const { autoTable } = await import("jspdf-autotable");

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 14;
  const ls = o.lancamentos;
  const tot = totais(ls);

  // ---------- Cabeçalho ----------
  doc.setFillColor(...AZUL_ESCURO);
  doc.rect(0, 0, W, 30, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("INVERTECH", M, 13);
  doc.setTextColor(...AZUL);
  doc.text("CLIMA", M + doc.getTextWidth("INVERTECH "), 13);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11);
  doc.text("Relatório financeiro", M, 21);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(t(`Período: ${dataBR(o.de)} a ${dataBR(o.ate)}  ·  ${o.filtro}`), M, 26);
  const emitido = new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  doc.text(t(`Emitido em ${emitido}`), W - M, 26, { align: "right" });

  // ---------- Resumo ----------
  let y = 38;
  const caixas: Array<[string, string, RGB]> = [
    ["Entradas", brl(tot.entradas), VERDE],
    ["Saídas", brl(tot.saidas), VERMELHO],
    ["Resultado", brl(tot.saldo), tot.saldo >= 0 ? AZUL : VERMELHO],
    ["Pendente", `${brl(tot.aPagar)} a pagar`, AMBAR],
  ];
  const cw = (W - 2 * M - 9) / 4;
  caixas.forEach(([rot, val, cor], i) => {
    const x = M + i * (cw + 3);
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(x, y, cw, 20, 2, 2, "FD");
    doc.setFillColor(...cor);
    doc.rect(x, y, 1.2, 20, "F");
    doc.setFontSize(8);
    doc.setTextColor(...CINZA);
    doc.setFont("helvetica", "normal");
    doc.text(rot.toUpperCase(), x + 4, y + 6.5);
    doc.setFontSize(i === 3 ? 9.5 : 12);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...cor);
    doc.text(val, x + 4, y + 14.5);
  });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...CINZA);
  doc.text(t(`${tot.qtd} lançamentos · ${brl(tot.aReceber)} a receber`), M, y + 25);
  y += 32;

  // ---------- Gráfico: entradas x saídas por mês ----------
  const meses = porMes(ls, o.de, o.ate);
  if (meses.length >= 1) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(t("Entradas x saídas por mês"), M, y);
    y += 4;
    const gh = 48;
    const gw = W - 2 * M;
    const max = Math.max(1, ...meses.map((m) => Math.max(m.entradas, m.saidas)));
    const base = y + gh;
    doc.setDrawColor(226, 232, 240);
    for (let i = 0; i <= 4; i++) {
      const yy = base - (gh * i) / 4;
      doc.line(M + 18, yy, M + gw, yy);
      doc.setFontSize(6.5);
      doc.setTextColor(...CINZA);
      doc.setFont("helvetica", "normal");
      doc.text(t(dinheiro((max * i) / 4).replace(/,\d\d$/, "")), M + 16, yy + 1, { align: "right" });
    }
    const area = gw - 20;
    const slot = area / meses.length;
    const bw = Math.min(8, slot / 2.8);
    meses.forEach((m, i) => {
      const cx = M + 20 + slot * i + slot / 2;
      const he = (m.entradas / max) * gh;
      const hs = (m.saidas / max) * gh;
      doc.setFillColor(...VERDE);
      if (he > 0) doc.rect(cx - bw - 0.3, base - he, bw, he, "F");
      doc.setFillColor(...VERMELHO);
      if (hs > 0) doc.rect(cx + 0.3, base - hs, bw, hs, "F");
      if (meses.length <= 18 || i % 2 === 0) {
        doc.setFontSize(6.5);
        doc.setTextColor(...CINZA);
        doc.text(rotuloMes(m.nome), cx, base + 4, { align: "center" });
      }
    });
    // legenda
    doc.setFillColor(...VERDE);
    doc.rect(W - M - 52, y - 6, 3, 3, "F");
    doc.setFontSize(7.5);
    doc.text("Entradas", W - M - 47.5, y - 3.6);
    doc.setFillColor(...VERMELHO);
    doc.rect(W - M - 30, y - 6, 3, 3, "F");
    doc.text(t("Saídas"), W - M - 25.5, y - 3.6);
    y = base + 10;
  }

  const estiloTabela = {
    theme: "grid" as const,
    margin: { left: M, right: M },
    styles: { fontSize: 8.5, cellPadding: 1.8, lineColor: [226, 232, 240] as RGB, textColor: [51, 65, 85] as RGB },
    headStyles: { fillColor: AZUL_ESCURO, textColor: 255, fontStyle: "bold" as const },
    alternateRowStyles: { fillColor: [248, 250, 252] as RGB },
  };
  const titulo = (txt: string) => {
    if (y > 260) {
      doc.addPage();
      y = 18;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(t(txt), M, y);
    y += 2.5;
  };
  const depois = () => {
    // @ts-expect-error lastAutoTable é adicionado pelo plugin
    y = (doc.lastAutoTable?.finalY ?? y) + 9;
  };

  // ---------- Resumo mensal ----------
  if (meses.length > 1) {
    titulo("Resumo por mês");
    autoTable(doc, {
      ...estiloTabela,
      startY: y,
      head: [["Mês", "Entradas", "Saídas", "Resultado"]],
      body: meses.map((m) => [rotuloMes(m.nome), brl(m.entradas), brl(m.saidas), brl(m.saldo)]),
      foot: [["Total", brl(tot.entradas), brl(tot.saidas), brl(tot.saldo)]],
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: "bold" },
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
    });
    depois();
  }

  // ---------- Por centro ----------
  const centros = agrupar(ls, (l) => t(nomeCentro(l))).sort((a, b) => a.nome.localeCompare(b.nome));
  if (centros.length) {
    titulo("Por centro (empresa e pessoal)");
    autoTable(doc, {
      ...estiloTabela,
      startY: y,
      head: [["Centro", "Lançamentos", "Entradas", "Saídas", "Resultado"]],
      body: centros.map((c) => [c.nome, String(c.qtd), brl(c.entradas), brl(c.saidas), brl(c.saldo)]),
      columnStyles: { 1: { halign: "center" }, 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" } },
    });
    depois();
  }

  // ---------- Por categoria (com barra) ----------
  const blocoCategoria = (tipo: "despesa" | "receita", nome: string, cor: RGB) => {
    const cats = porCategoria(ls, tipo);
    if (!cats.length) return;
    titulo(nome);
    autoTable(doc, {
      ...estiloTabela,
      startY: y,
      head: [["Categoria", "Valor", "%", ""]],
      body: cats.map((c) => [t(c.nome), brl(c.valor), `${(c.pct * 100).toFixed(1).replace(".", ",")}%`, ""]),
      columnStyles: { 1: { halign: "right", cellWidth: 32 }, 2: { halign: "right", cellWidth: 16 }, 3: { cellWidth: 50 } },
      didDrawCell: (d) => {
        if (d.section === "body" && d.column.index === 3) {
          const pct = cats[d.row.index]?.pct ?? 0;
          doc.setFillColor(...cor);
          doc.rect(d.cell.x + 2, d.cell.y + d.cell.height / 2 - 1.5, (d.cell.width - 4) * pct, 3, "F");
        }
      },
    });
    depois();
  };
  blocoCategoria("despesa", "Saídas por categoria", VERMELHO);
  blocoCategoria("receita", "Entradas por categoria", VERDE);

  // ---------- Por quem lançou ----------
  const quem = agrupar(ls, (l) => l.lancado_por_nome ?? "Não informado");
  if (quem.length) {
    titulo("Por quem lançou");
    autoTable(doc, {
      ...estiloTabela,
      startY: y,
      head: [["Pessoa", "Lançamentos", "Entradas", "Saídas"]],
      body: quem.map((c) => [c.nome, String(c.qtd), brl(c.entradas), brl(c.saidas)]),
      columnStyles: { 1: { halign: "center" }, 2: { halign: "right" }, 3: { halign: "right" } },
    });
    depois();
  }

  // ---------- Caixinhas ----------
  const cxs = o.caixinhas ?? [];
  if (cxs.length) {
    titulo("Caixinhas (dinheiro guardado)");
    const totalCx = cxs.reduce((a, c) => a + c.saldo_ate, 0);
    autoTable(doc, {
      ...estiloTabela,
      startY: y,
      head: [["Caixinha", "De quem", "Meta", "Saldo no fim", "Guardou", "Rendeu", "Resgatou"]],
      body: cxs.map((c) => [
        t(c.nome),
        t(nomeDono(c)),
        c.meta ? brl(c.meta) : "-",
        brl(c.saldo_ate),
        brl(c.guardou),
        brl(c.rendeu),
        brl(c.resgatou),
      ]),
      foot: [["Total guardado", "", "", brl(totalCx), "", "", ""]],
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: "bold" },
      columnStyles: { 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" }, 6: { halign: "right" } },
    });
    depois();
  }

  // ---------- Lista detalhada ----------
  if (o.incluirLista && ls.length) {
    titulo("Lançamentos detalhados");
    const ordenados = [...ls].sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id);
    autoTable(doc, {
      ...estiloTabela,
      startY: y,
      styles: { ...estiloTabela.styles, fontSize: 7.5 },
      head: [["Data", "Descrição", "Centro", "Categoria", "Lançou", "Situação", "Valor"]],
      body: ordenados.map((l) => [
        dataBR(l.data),
        t(l.descricao),
        t(nomeCentro(l)),
        t(l.categoria_nome ?? "-"),
        l.lancado_por_nome ?? "-",
        l.status === "pago" ? (l.tipo === "receita" ? "Recebido" : "Pago") : "Pendente",
        `${l.tipo === "receita" ? "+" : "-"} ${brl(l.valor)}`,
      ]),
      columnStyles: { 0: { cellWidth: 17 }, 6: { halign: "right", cellWidth: 27 } },
      didParseCell: (d) => {
        if (d.section === "body" && d.column.index === 6) {
          const l = ordenados[d.row.index];
          d.cell.styles.textColor = l.tipo === "receita" ? [5, 150, 105] : [220, 38, 38];
          d.cell.styles.fontStyle = "bold";
        }
      },
    });
  }

  // ---------- Rodapé ----------
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(...CINZA);
    doc.setFont("helvetica", "normal");
    const H = doc.internal.pageSize.getHeight();
    doc.text(`${MARCA.nome} · ${MARCA.cidade} · Sistema interno`, M, H - 8);
    doc.text(t(`Página ${i} de ${n}`), W - M, H - 8, { align: "right" });
  }

  doc.save(`relatorio-financeiro_${o.de}_a_${o.ate}.pdf`);
}

/** Planilha CSV (abre direto no Excel em português). */
export function baixarCsv(ls: Lancamento[], de: string, ate: string) {
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const linhas = [
    ["Data", "Tipo", "Descrição", "Centro", "Categoria", "Forma de pagamento", "Situação", "Vencimento", "Lançado por", "Valor", "Observação"],
    ...[...ls]
      .sort((a, b) => a.data.localeCompare(b.data))
      .map((l) => [
        dataBR(l.data),
        l.tipo === "receita" ? "Entrada" : "Saída",
        l.descricao,
        nomeCentro(l),
        l.categoria_nome ?? "",
        l.forma_pagamento ?? "",
        l.status === "pago" ? "Pago" : "Pendente",
        dataBR(l.vencimento),
        l.lancado_por_nome ?? "",
        (l.tipo === "receita" ? l.valor : -l.valor).toFixed(2).replace(".", ","),
        l.observacao ?? "",
      ]),
  ];
  const csv = "﻿" + linhas.map((r) => r.map((c) => esc(String(c))).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `lancamentos_${de}_a_${ate}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
