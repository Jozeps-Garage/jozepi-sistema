import { formatShortDate } from "@/lib/reports/date-range";
import { ajusteDaOS, resumir, type ResumoDoPeriodo } from "@/lib/reports/linhas";
import { formatGeneratedAt } from "@/lib/timezone";
import type {
  ReportClient,
  ReportTransactionRow,
  WorkshopInfo,
} from "@/lib/reports/types";

export interface ReportsReceiptRow {
  sequentialNumber: number | null;
  date: string;
  /** Um por serviço da OS, e o desconto ou acréscimo por último. */
  linhas: { texto: string; valor: number }[];
}

export interface ReportsReceiptGroup {
  clientName: string;
  clientPhone: string | null;
  clientDocument: string | null;
  clientAddress: string | null;
  rows: ReportsReceiptRow[];
  subtotal: number;
}

export interface ReportsReceiptPayload {
  workshop: WorkshopInfo;
  generatedAtLabel: string;
  /** Os dias dos serviços, não o período escolhido na tela. */
  datas: string;
  referenteA: string;
  groups: ReportsReceiptGroup[];
  grandTotal: number;
}

export interface ReportsListExportPayload {
  workshop: WorkshopInfo;
  generatedAtLabel: string;
  periodLabel: string;
  /** Só quando a tela está filtrada por um. */
  clientLabel: string | null;
  resumo: ResumoDoPeriodo;
  receitas: ReportTransactionRow[];
  despesas: ReportTransactionRow[];
}

function linhasDoComprovante(row: ReportTransactionRow) {
  if (row.items.length === 0) {
    return [{ texto: row.description, valor: row.amount }];
  }
  const linhas = row.items.map((item) => ({
    texto: item.quantity > 1 ? `${item.name} (${item.quantity}x)` : item.name,
    valor: item.subtotal,
  }));
  // Sem esta linha os serviços somavam 730 e o total dizia 650.
  const ajuste = ajusteDaOS(row);
  if (ajuste !== 0) {
    linhas.push({ texto: ajuste < 0 ? "Desconto" : "Acréscimo", valor: ajuste });
  }
  return linhas;
}

/**
 * O comprovante de serviço: um bloco por cliente, com subtotal. Só receita
 * entra, porque compra da oficina não é serviço prestado a ninguém.
 */
export function buildReceiptPayload({
  rows,
  clients,
  workshop,
}: {
  rows: ReportTransactionRow[];
  clients: ReportClient[];
  workshop: WorkshopInfo;
}): ReportsReceiptPayload {
  const clientsById = new Map(clients.map((client) => [client.id, client]));
  const groups = new Map<string, ReportsReceiptGroup>();
  const receitas = rows
    .filter((row) => row.type === "receita")
    .sort((a, b) => b.feitoEm.localeCompare(a.feitoEm));

  for (const row of receitas) {
    const key = row.clientId ?? `sem-cliente-${row.clientName}`;
    const client = row.clientId ? clientsById.get(row.clientId) : undefined;
    let group = groups.get(key);

    if (!group) {
      group = {
        clientName: row.clientName,
        clientPhone: client?.phone ?? null,
        clientDocument: client?.document ?? null,
        clientAddress: client?.address ?? null,
        rows: [],
        subtotal: 0,
      };
      groups.set(key, group);
    }

    group.rows.push({
      sequentialNumber: row.sequentialNumber,
      date: formatShortDate(row.feitoEm),
      linhas: linhasDoComprovante(row),
    });
    group.subtotal += row.amount;
  }

  const sortedGroups = [...groups.values()].sort((a, b) =>
    a.clientName.localeCompare(b.clientName, "pt-BR")
  );
  const ultimo = receitas[0]?.feitoEm;
  const primeiro = receitas.at(-1)?.feitoEm;

  return {
    workshop,
    generatedAtLabel: formatGeneratedAt(new Date(), workshop.timezone),
    datas:
      !primeiro || !ultimo
        ? ""
        : primeiro === ultimo
          ? formatShortDate(ultimo)
          : `${formatShortDate(primeiro)} a ${formatShortDate(ultimo)}`,
    referenteA:
      sortedGroups.length === 1
        ? sortedGroups[0].clientName
        : `${sortedGroups.length} clientes`,
    groups: sortedGroups,
    grandTotal: resumir(receitas).receitas,
  };
}

export function buildListExportPayload({
  rows,
  workshop,
  periodLabel,
  clientLabel,
}: {
  rows: ReportTransactionRow[];
  workshop: WorkshopInfo;
  periodLabel: string;
  clientLabel: string | null;
}): ReportsListExportPayload {
  const sortedRows = [...rows].sort((a, b) => b.date.localeCompare(a.date));

  return {
    workshop,
    generatedAtLabel: formatGeneratedAt(new Date(), workshop.timezone),
    periodLabel,
    clientLabel,
    resumo: resumir(rows),
    receitas: sortedRows.filter((row) => row.type === "receita"),
    despesas: sortedRows.filter((row) => row.type === "despesa"),
  };
}
