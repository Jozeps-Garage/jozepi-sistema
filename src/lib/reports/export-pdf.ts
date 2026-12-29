import { jsPDF } from "jspdf";
import autoTable, { type CellHookData } from "jspdf-autotable";
import { formatSequentialNumber } from "@/lib/reports/sequential-number";
import { formatShortDate } from "@/lib/reports/date-range";
import type {
  ReportsListExportPayload,
  ReportsReceiptPayload,
} from "@/lib/reports/export-data";
import {
  PDF_PAGE_MARGIN,
  PDF_PRIMARY,
  PDF_SUCCESS,
  PDF_MUTED,
  drawPdfCompanyHeader,
  drawPdfPageFooters,
  ensurePdfSpace,
  getPdfAutoTableFinalY,
  loadPdfLogoImage,
  pdfFileSlug,
  pdfMoney,
} from "@/lib/pdf/brand";

/**
 * `"download"` baixa o arquivo; `"open"` abre numa aba para ler antes de
 * salvar — é o que a linha da tabela faz, porque na maioria das vezes se quer
 * conferir o comprovante, não arquivá-lo.
 */
export type ReceiptPdfMode = "download" | "open";

/** `columnStyles` só vale para o corpo: sem isto o título "Valor" fica à
 *  esquerda dos números. */
function tituloADireita(coluna: number) {
  return (cell: CellHookData) => {
    if (cell.section === "head" && cell.column.index === coluna) {
      cell.cell.styles.halign = "right";
    }
  };
}

export async function exportReceiptToPdf(
  payload: ReportsReceiptPayload,
  mode: ReceiptPdfMode = "download"
) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const logo = payload.workshop.logoUrl
    ? await loadPdfLogoImage(payload.workshop.logoUrl)
    : null;
  let y = drawPdfCompanyHeader(doc, {
    workshop: payload.workshop,
    logo,
    documentTitle: "Comprovante de Prestação de Serviço",
    rightLines: [`Data: ${payload.datas}`, `Cliente: ${payload.referenteA}`],
  });

  payload.groups.forEach((group) => {
    y = ensurePdfSpace(doc, y, 40);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...PDF_PRIMARY);
    doc.text(group.clientName, PDF_PAGE_MARGIN, y);
    y += 5;

    const contactParts = [
      group.clientDocument ? `Documento: ${group.clientDocument}` : null,
      group.clientPhone ?? null,
      group.clientAddress ?? null,
    ].filter(Boolean);

    if (contactParts.length > 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(...PDF_MUTED);
      const contactLines = doc.splitTextToSize(
        contactParts.join(" · "),
        doc.internal.pageSize.getWidth() - PDF_PAGE_MARGIN * 2
      );
      doc.text(contactLines, PDF_PAGE_MARGIN, y);
      y += contactLines.length * 4 + 2;
    }

    y += 2;
    autoTable(doc, {
      startY: y,
      margin: { left: PDF_PAGE_MARGIN, right: PDF_PAGE_MARGIN },
      head: [["Nº", "Data", "Serviço", "Valor"]],
      // Cada serviço da OS ocupa a sua linha, com o que foi cobrado por ele —
      // o mesmo formato do orçamento. Número e data só na primeira, senão a
      // repetição rouba a leitura de qual OS é qual.
      body: group.rows.flatMap((row) =>
        row.linhas.map((linha, index) => [
          index === 0 ? formatSequentialNumber("receita", row.sequentialNumber) : "",
          index === 0 ? row.date : "",
          linha.texto,
          pdfMoney(linha.valor),
        ])
      ),
      headStyles: { fillColor: PDF_PRIMARY, textColor: 255 },
      styles: { fontSize: 8.5 },
      columnStyles: {
        0: { cellWidth: 22 },
        3: { halign: "right" },
      },
      didParseCell: tituloADireita(3),
    });
    y = getPdfAutoTableFinalY(doc) + 6;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_SUCCESS);
    doc.text(
      `Subtotal: ${pdfMoney(group.subtotal)}`,
      doc.internal.pageSize.getWidth() - PDF_PAGE_MARGIN,
      y,
      { align: "right" }
    );
    y += 10;
  });

  y = ensurePdfSpace(doc, y, 20);
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(...PDF_PRIMARY);
  doc.roundedRect(PDF_PAGE_MARGIN, y, pageWidth - PDF_PAGE_MARGIN * 2, 14, 2, 2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text("TOTAL GERAL", PDF_PAGE_MARGIN + 5, y + 9);
  doc.text(pdfMoney(payload.grandTotal), pageWidth - PDF_PAGE_MARGIN - 5, y + 9, {
    align: "right",
  });

  drawPdfPageFooters(
    doc,
    `Comprovante emitido em ${payload.generatedAtLabel} · ${payload.workshop.name}`
  );

  const nome = `comprovante-${pdfFileSlug(payload.referenteA)}.pdf`;

  if (mode === "open") {
    // Blob em aba nova: o visualizador do navegador já traz imprimir e salvar.
    const url = doc.output("bloburl") as unknown as string;
    const aba = window.open(url, "_blank");
    // Bloqueador de pop-up: sem aba, baixa, que é melhor do que nada acontecer.
    if (!aba) doc.save(nome);
    return;
  }

  doc.save(nome);
}

/** O relatório do período: o resumo, tudo o que entrou e tudo o que saiu. */
export async function exportListToPdf(payload: ReportsListExportPayload) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const logo = payload.workshop.logoUrl
    ? await loadPdfLogoImage(payload.workshop.logoUrl)
    : null;
  const margin = { left: PDF_PAGE_MARGIN, right: PDF_PAGE_MARGIN };
  let y = drawPdfCompanyHeader(doc, {
    workshop: payload.workshop,
    logo,
    documentTitle: "Relatório de receitas e despesas",
    rightLines: [payload.periodLabel, "Pelo dia do pagamento"],
  });

  const { resumo } = payload;
  autoTable(doc, {
    startY: y,
    margin,
    theme: "plain",
    head: [["Receitas", "Despesas", "Lucro líquido", "Atendimentos"]],
    body: [
      [
        pdfMoney(resumo.receitas),
        pdfMoney(resumo.despesas),
        pdfMoney(resumo.lucro),
        String(resumo.atendimentos),
      ],
    ],
    headStyles: { textColor: PDF_MUTED, fontStyle: "normal", fontSize: 8.5 },
    bodyStyles: { textColor: PDF_PRIMARY, fontStyle: "bold", fontSize: 13 },
    styles: { cellPadding: { top: 0.5, bottom: 0.5, left: 0, right: 2 } },
  });
  y = getPdfAutoTableFinalY(doc) + 9;

  const secoes = [
    {
      titulo: "Receitas",
      colunas: ["Pago em", "Nº", "Cliente", "Serviço", "Valor"],
      linhas: payload.receitas.map((row) => [row.clientName, row.description]),
      rows: payload.receitas,
    },
    {
      titulo: "Despesas",
      colunas: ["Pago em", "Nº", "Descrição", "Fornecedor", "Valor"],
      linhas: payload.despesas.map((row) => [row.description, row.clientName]),
      rows: payload.despesas,
    },
  ];

  for (const secao of secoes) {
    if (secao.rows.length === 0) continue;
    y = ensurePdfSpace(doc, y, 30);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...PDF_PRIMARY);
    doc.text(`${secao.titulo} (${secao.rows.length})`, PDF_PAGE_MARGIN, y);
    autoTable(doc, {
      startY: y + 3,
      margin,
      head: [secao.colunas],
      body: secao.rows.map((row, index) => [
        formatShortDate(row.date),
        formatSequentialNumber(row.type, row.sequentialNumber),
        ...secao.linhas[index],
        pdfMoney(row.amount),
      ]),
      headStyles: { fillColor: PDF_PRIMARY, textColor: 255 },
      styles: { fontSize: 8.5 },
      columnStyles: {
        0: { cellWidth: 21 },
        1: { cellWidth: 17 },
        2: { cellWidth: 52 },
        4: { cellWidth: 26, halign: "right" },
      },
      didParseCell: tituloADireita(4),
    });
    y = getPdfAutoTableFinalY(doc) + 10;
  }

  drawPdfPageFooters(
    doc,
    `Gerado em ${payload.generatedAtLabel} · ${payload.workshop.name}`
  );
  doc.save(`relatorio-${pdfFileSlug(payload.periodLabel)}.pdf`);
}
