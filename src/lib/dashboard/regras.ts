import { cashDate, toMoneyNumber } from "@/lib/finance/types";
import { addMonthsToYearMonth } from "@/lib/timezone";

export interface LancamentoDoCaixa {
  type: string;
  amount: number | string;
  transaction_date: string;
  effective_date: string | null;
}

export interface MesDoCaixa {
  /** "2026-12" */
  mes: string;
  label: string;
  revenue: number;
  expense: number;
}

/** Os últimos meses, terminando no atual, do mais antigo para o mais novo. */
export function ultimosMeses(ano: number, mes: number, quantos: number) {
  return Array.from({ length: quantos }, (_, i) => {
    const m = addMonthsToYearMonth(ano, mes, i - quantos + 1);
    return `${m.year}-${String(m.month).padStart(2, "0")}`;
  });
}

/**
 * O que entrou e saiu em cada mês, pelo dia em que o dinheiro se moveu — a
 * mesma conta do Financeiro. Espera só lançamentos já pagos.
 */
export function caixaPorMes(
  lancamentos: readonly LancamentoDoCaixa[],
  meses: readonly string[]
): MesDoCaixa[] {
  const porMes = new Map(meses.map((mes) => [mes, { revenue: 0, expense: 0 }]));
  for (const lancamento of lancamentos) {
    const soma = porMes.get(cashDate(lancamento).slice(0, 7));
    if (!soma) continue;
    if (lancamento.type === "receita") soma.revenue += toMoneyNumber(lancamento.amount);
    if (lancamento.type === "despesa") soma.expense += toMoneyNumber(lancamento.amount);
  }
  return meses.map((mes) => {
    const [ano, numero] = mes.split("-").map(Number);
    const label = new Date(ano, numero - 1, 1)
      .toLocaleDateString("pt-BR", { month: "short" })
      .replace(".", "");
    return { mes, label, ...porMes.get(mes)! };
  });
}

/** "Ter 29": são só os próximos sete dias, o mês não faz falta, e com ele a
 *  data quebrava em três linhas. */
function diaDaSemana(data: string) {
  const [ano, mes, dia] = data.split("-").map(Number);
  const semana = new Intl.DateTimeFormat("pt-BR", { weekday: "short" })
    .format(new Date(ano, mes - 1, dia))
    .replace(".", "");
  return `${semana.charAt(0).toLocaleUpperCase("pt-BR")}${semana.slice(1)} ${dia}`;
}

export interface PeriodoNaLoja {
  scheduled_date: string;
  scheduled_end_date: string | null;
  scheduled_start: string | null;
  scheduled_end: string | null;
}

/**
 * As duas linhas curtas ao lado do cliente. Quem chegou antes de hoje e ainda
 * não saiu interessa pela saída, não pela chegada, que já passou.
 */
export function quandoNaAgenda(item: PeriodoNaLoja, hoje: string) {
  const hora = (valor: string | null) => valor?.slice(0, 5) ?? "";
  if (item.scheduled_date < hoje) {
    const saida = item.scheduled_end_date ?? item.scheduled_date;
    return {
      dia: "Na loja",
      hora:
        saida === hoje
          ? `sai ${hora(item.scheduled_end) || "hoje"}`
          : `até ${diaDaSemana(saida).toLocaleLowerCase("pt-BR")}`,
      hoje: true,
    };
  }
  const ehHoje = item.scheduled_date === hoje;
  return {
    dia: ehHoje ? "Hoje" : diaDaSemana(item.scheduled_date),
    hora: hora(item.scheduled_start),
    hoje: ehHoje,
  };
}
