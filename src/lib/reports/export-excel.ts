import * as XLSX from "xlsx";
import { formatSequentialNumber } from "@/lib/reports/sequential-number";
import { pdfFileSlug } from "@/lib/pdf/brand";
import type { ReportsListExportPayload } from "@/lib/reports/export-data";

const FORMATO_DINHEIRO = '"R$" #,##0.00;[Red]-"R$" #,##0.00';
const FORMATO_DATA = "dd/mm/yyyy";

type Celula = string | number | XLSX.CellObject;

function dinheiro(valor: number): XLSX.CellObject {
  return { t: "n", v: Math.round(valor * 100) / 100, z: FORMATO_DINHEIRO };
}

/**
 * A data como o Excel a guarda, em dias desde 1900. Passando `Date`, o fuso de
 * quem exporta entra na conta e o dia pode sair o da véspera.
 */
function data(dia: string): XLSX.CellObject {
  const [ano, mes, d] = dia.split("-").map(Number);
  return { t: "n", v: Date.UTC(ano, mes - 1, d) / 86_400_000 + 25_569, z: FORMATO_DATA };
}

/**
 * Valor e data vão como número, não como texto: assim dá para somar, filtrar e
 * ordenar na planilha. Despesa vai negativa, para a coluna somar o lucro.
 */
export function montarPlanilha(payload: ReportsListExportPayload) {
  const { resumo } = payload;
  const linhas: Celula[][] = [
    [payload.workshop.name],
    [`Período: ${payload.periodLabel}`],
    ...(payload.clientLabel ? [[`Cliente: ${payload.clientLabel}`]] : []),
    [`Gerado em ${payload.generatedAtLabel}`],
    [],
    ["Receitas", dinheiro(resumo.receitas)],
    ...(payload.clientLabel
      ? []
      : [
          ["Despesas", dinheiro(-resumo.despesas)],
          ["Lucro líquido", dinheiro(resumo.lucro)],
        ]),
    [],
    [
      "Data",
      "Pago em",
      "Nº",
      "Tipo",
      "Cliente ou fornecedor",
      "Descrição",
      "Categoria",
      "Valor",
    ],
    ...[...payload.receitas, ...payload.despesas]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((row) => [
        data(row.date),
        row.pagoEm ? data(row.pagoEm) : "",
        formatSequentialNumber(row.type, row.sequentialNumber),
        row.type === "receita" ? "Receita" : "Despesa",
        row.clientName,
        row.description,
        row.category,
        dinheiro(row.type === "receita" ? row.amount : -row.amount),
      ]),
  ];

  const sheet = XLSX.utils.aoa_to_sheet(linhas);
  sheet["!cols"] = [14, 14, 9, 10, 32, 42, 16, 15].map((wch) => ({ wch }));
  return sheet;
}

export function exportReportsToExcel(payload: ReportsListExportPayload) {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, montarPlanilha(payload), "Lançamentos");
  XLSX.writeFile(
    workbook,
    `relatorio-${pdfFileSlug(payload.clientLabel ? `${payload.clientLabel} ${payload.periodLabel}` : payload.periodLabel)}.xlsx`
  );
}
