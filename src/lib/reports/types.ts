export interface ReportClient {
  id: string;
  name: string;
  phone: string | null;
  document: string | null;
  address: string | null;
}

export interface WorkshopInfo {
  name: string;
  document: string | null;
  phone: string | null;
  address: string | null;
  logoUrl: string | null;
  timezone: string;
}

/** Um serviço da OS, com o que foi cobrado por ele. */
export interface ReportServiceItem {
  name: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export type ReportTransactionType = "receita" | "despesa";

export interface ReportTransactionRow {
  id: string;
  type: ReportTransactionType;
  /**
   * Dia em que o dinheiro entrou ou saiu, o mesmo que o Financeiro usa. No que
   * ainda não foi pago, o dia em que vence.
   */
  date: string;
  /** Dia do serviço ou da compra: é o que vai no comprovante do cliente. */
  feitoEm: string;
  pago: boolean;
  clientId: string | null;
  /** O cliente na receita, o fornecedor na despesa. Vazio: despesa sem um. */
  clientName: string;
  description: string;
  category: string;
  amount: number;
  sequentialNumber: number | null;
  /** Vazio na despesa e na receita avulsa: elas não têm serviços por baixo. */
  items: ReportServiceItem[];
}

export interface ReportsSourceData {
  workshop: WorkshopInfo;
  clients: ReportClient[];
  rows: ReportTransactionRow[];
}
