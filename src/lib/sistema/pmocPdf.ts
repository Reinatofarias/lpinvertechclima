import { nomeEquipamento } from "./clientes";
import { MARCA, rgbMarca } from "./marca";
import type { ChecklistItem } from "./ordens";

// Relatório de manutenção do contrato PMOC (gerado no navegador).

export interface DadosPmoc {
  contrato: {
    id: number;
    nome: string;
    periodicidade_meses: number;
    responsavel_tecnico: string | null;
    inicio: string;
    fim: string | null;
    proxima_visita: string | null;
    cliente_nome: string;
    documento: string | null;
    telefone: string | null;
    endereco: string | null;
    bairro: string | null;
    cidade: string | null;
  };
  visitas: Array<{
    id: number;
    tipo_servico: string;
    concluido_em: string;
    checklist: ChecklistItem[];
    equipamento_ids: number[];
    observacao_tecnico: string | null;
    recibo_assinado_por: string | null;
    tecnicos: string | null;
  }>;
  equipamentos: Array<{
    id: number;
    tipo: string;
    marca: string | null;
    modelo: string | null;
    btus: number | null;
    local: string | null;
    numero_serie: string | null;
    ultima_manutencao: string | null;
  }>;
}

type RGB = [number, number, number];
const ESCURO: RGB = [10, 22, 40];
const TEXTO: RGB = [15, 23, 42];
const CINZA: RGB = [100, 116, 139];
const t = (s: string) => s.replace(/[\u00a0\u202f]/g, " ").replace(/[–—]/g, "-");
const br = (iso: string | null) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "-");
const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Araguaina" });

export async function gerarPdfPmoc(d: DadosPmoc, de: string, ate: string, salvar = true) {
  const { jsPDF } = await import("jspdf");
  const { autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;
  const k = d.contrato;

  doc.setFillColor(...ESCURO);
  doc.rect(0, 0, W, 28, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.text(t(MARCA.nome), M, 13);
  doc.setFontSize(11);
  doc.text("RELATÓRIO DE MANUTENÇÃO - PMOC", W - M, 13, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(t(`${MARCA.cidade} · ${MARCA.telefone} · ${MARCA.site}`), M, 20);
  doc.text(`Período: ${br(de)} a ${br(ate)}`, W - M, 20, { align: "right" });

  let y = 36;
  const depois = () => (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
  const titulo = (s: string) => {
    if (y + 22 > H - 16) {
      doc.addPage();
      y = 18;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...TEXTO);
    doc.text(s, M, y);
    y += 3;
  };
  const estilo = {
    margin: { left: M, right: M, bottom: 16 },
    theme: "grid" as const,
    styles: { fontSize: 8.5, cellPadding: 1.8, lineColor: [226, 232, 240] as RGB, textColor: [51, 65, 85] as RGB },
    headStyles: { fillColor: rgbMarca(), textColor: 255, fontStyle: "bold" as const },
  };

  titulo("Cliente e contrato");
  autoTable(doc, {
    ...estilo,
    startY: y,
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 45 } },
    body: [
      ["Cliente", t(k.cliente_nome) + (k.documento ? ` (${k.documento})` : "")],
      ["Endereço", t([k.endereco, k.bairro, k.cidade].filter(Boolean).join(", ")) || "-"],
      ["Contrato", t(`${k.nome} - desde ${br(k.inicio)}${k.fim ? ` até ${br(k.fim)}` : ""}`)],
      ["Visitas", k.periodicidade_meses === 1 ? "Mensais" : `A cada ${k.periodicidade_meses} meses`],
      ["Próxima visita", br(k.proxima_visita)],
      ["Responsável técnico", t(k.responsavel_tecnico ?? "") || "Não informado"],
    ],
  });
  y = depois() + 9;

  titulo(`Aparelhos (${d.equipamentos.length})`);
  autoTable(doc, {
    ...estilo,
    startY: y,
    head: [["Local", "Aparelho", "Modelo", "Nº de série", "Última manutenção"]],
    body: d.equipamentos.length
      ? d.equipamentos.map((e) => [t(e.local ?? "-"), t(nomeEquipamento({ ...e, local: null })), t(e.modelo ?? "-"), t(e.numero_serie ?? "-"), br(e.ultima_manutencao)])
      : [[{ content: "Nenhum aparelho cadastrado.", colSpan: 5 }]],
  });
  y = depois() + 9;

  titulo(`Manutenções realizadas no período (${d.visitas.length})`);
  autoTable(doc, {
    ...estilo,
    startY: y,
    rowPageBreak: "avoid",
    head: [["Data", "Nº", "Aparelhos atendidos", "O que foi feito", "Técnicos"]],
    columnStyles: { 0: { cellWidth: 20 }, 1: { cellWidth: 14 }, 2: { cellWidth: 45 }, 4: { cellWidth: 28 } },
    body: d.visitas.length
      ? d.visitas.map((v) => {
          const aps = v.equipamento_ids.map((i) => d.equipamentos.find((e) => e.id === i)).filter((e) => e !== undefined);
          const feitos = v.checklist.filter((c) => c.feito).map((c) => c.item);
          const faltou = v.checklist.filter((c) => !c.feito).map((c) => c.item);
          return [
            dia(v.concluido_em),
            String(v.id).padStart(5, "0"),
            t(aps.map((e) => nomeEquipamento(e)).join("\n")) || "-",
            t(
              [
                feitos.length ? feitos.join("; ") : "Sem itens marcados no checklist",
                faltou.length ? `Não marcado: ${faltou.join("; ")}` : "",
                v.observacao_tecnico ? `Observação: ${v.observacao_tecnico}` : "",
              ]
                .filter(Boolean)
                .join("\n"),
            ),
            t(v.tecnicos ?? "-"),
          ];
        })
      : [[{ content: "Nenhuma visita concluída neste período.", colSpan: 5 }]],
  });
  y = depois() + 24;

  if (y + 12 > H - 16) {
    doc.addPage();
    y = 40;
  }
  doc.setDrawColor(...CINZA);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...TEXTO);
  const larg = (W - 2 * M - 14) / 2;
  for (const [x, l1, l2] of [
    [M, k.responsavel_tecnico ?? "Responsável técnico", k.responsavel_tecnico ? "Responsável técnico" : "Nome e registro"],
    [M + larg + 14, k.cliente_nome, "Cliente"],
  ] as const) {
    doc.line(x, y, x + larg, y);
    doc.text(doc.splitTextToSize(t(l1), larg)[0], x + larg / 2, y + 4.5, { align: "center" });
    doc.text(l2, x + larg / 2, y + 9, { align: "center" });
  }

  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(...CINZA);
    doc.text(t(`Emitido em ${new Date().toLocaleDateString("pt-BR")} por ${MARCA.nome}`), M, H - 8);
    doc.text(`${i}/${n}`, W - M, H - 8, { align: "right" });
  }
  const nome = `pmoc-${k.cliente_nome.normalize("NFD").replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()}-${ate}.pdf`;
  if (salvar) doc.save(nome);
  return { blob: doc.output("blob"), nome };
}
