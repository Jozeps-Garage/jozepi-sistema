import { cashDate, isPaidCashStatus } from "@/lib/finance/cash";
import { toMoneyNumber } from "@/lib/finance/types";
import type {
  ReportServiceItem,
  ReportTransactionRow,
  ReportTransactionType,
} from "./types";

export interface LancamentoDoBanco {
  id: string;
  type: ReportTransactionType;
  description: string;
  amount: number | string;
  category: string | null;
  service_order_id: string | null;
  supplier_id: string | null;
  transaction_date: string;
  effective_date: string | null;
  due_date: string | null;
  payment_status: string | null;
  sequential_number: number | null;
}

/** O que a OS diz sobre a receita que saiu dela. */
export interface AtendimentoDaOS {
  clientId: string | null;
  clientName: string | null;
  paymentStatus: string | null;
  items: ReportServiceItem[];
}

/**
 * Um lançamento do banco virando linha do relatório. Nulo: cancelado, que não é
 * dinheiro nenhum.
 *
 * A data é a do pagamento, como no Financeiro. Pela do lançamento, as duas
 * telas davam números diferentes para o mesmo mês: o serviço de 30/11 pago em
 * 01/12 era novembro aqui e dezembro lá.
 */
export function montarLinha(
  lancamento: LancamentoDoBanco,
  atendimento: AtendimentoDaOS | undefined,
  fornecedor: string
): ReportTransactionRow | null {
  const receita = lancamento.type === "receita";
  // Quem manda na receita de OS é o pagamento da OS. Sem ela (foi reaberta), o
  // dinheiro não está confirmado.
  const status =
    receita && lancamento.service_order_id
      ? atendimento
        ? atendimento.paymentStatus
        : "pendente"
      : lancamento.payment_status;
  if (status === "cancelado") return null;

  const pago = isPaidCashStatus(status);
  const items = receita ? atendimento?.items ?? [] : [];
  const category = lancamento.category ?? "Outros";

  return {
    id: lancamento.id,
    type: lancamento.type,
    date: pago
      ? cashDate(lancamento)
      : lancamento.due_date || lancamento.transaction_date,
    feitoEm: lancamento.transaction_date,
    pago,
    clientId: receita ? atendimento?.clientId ?? null : null,
    clientName: receita ? atendimento?.clientName ?? "Avulso" : fornecedor,
    description: receita
      ? items.map((item) => item.name).join(", ") || lancamento.description || category
      : lancamento.description,
    category,
    amount: toMoneyNumber(lancamento.amount),
    sequentialNumber: lancamento.sequential_number,
    items,
  };
}

export interface ResumoDoPeriodo {
  receitas: number;
  despesas: number;
  lucro: number;
  atendimentos: number;
  /** Quanto cada atendimento rendeu em média. Nulo sem nenhum. */
  media: number | null;
}

export function resumir(rows: ReportTransactionRow[]): ResumoDoPeriodo {
  let receitas = 0;
  let despesas = 0;
  let atendimentos = 0;
  for (const row of rows) {
    if (row.type === "despesa") {
      despesas += row.amount;
    } else {
      receitas += row.amount;
      atendimentos += 1;
    }
  }
  return {
    receitas,
    despesas,
    lucro: receitas - despesas,
    atendimentos,
    media: atendimentos > 0 ? receitas / atendimentos : null,
  };
}

/**
 * O que falta para os serviços da OS chegarem ao que foi cobrado: negativo é
 * desconto, positivo é acréscimo. Zero sem serviços para comparar.
 */
export function ajusteDaOS(row: Pick<ReportTransactionRow, "amount" | "items">) {
  if (row.items.length === 0) return 0;
  const precoCheio = row.items.reduce((total, item) => total + item.subtotal, 0);
  // `|| 0` troca o -0 que o arredondamento deixa quando os dois são iguais.
  return Math.round((row.amount - precoCheio) * 100) / 100 || 0;
}
