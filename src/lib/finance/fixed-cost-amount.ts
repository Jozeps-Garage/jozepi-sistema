import { toCurrencyNumber } from "@/lib/reports/date-range";

/** `fixed_cost:<id>:<ano-mês>` — o custo que lançou, e o mês que ele lançou. */
export function fixedCostExpenseSource(costId: string, yearMonth: string) {
  return `fixed_cost:${costId}:${yearMonth}`;
}

/** Só o que esta conta precisa saber de um custo fixo. */
export interface CustoParaConta {
  id: string;
  kind: "real" | "estimated";
  amount: number | string | null;
}

export interface LancamentoParaConta {
  amount: number | string | null;
}

/**
 * Quanto foi lançado da última vez para um custo estimado.
 *
 * A chave carrega o ano-mês no fim, então a maior string é o lançamento mais
 * recente — vale enquanto o mês for sempre `AAAA-MM` com dois dígitos.
 */
export function getLastLaunchedEstimatedAmount(
  costId: string,
  bySource: ReadonlyMap<string, LancamentoParaConta>
) {
  const prefixo = `fixed_cost:${costId}:`;
  let maiorChave = "";
  let valor = 0;

  bySource.forEach((tx, source) => {
    if (!source.startsWith(prefixo) || source <= maiorChave) return;
    maiorChave = source;
    valor = toCurrencyNumber(tx.amount);
  });

  return valor;
}

/**
 * Quanto um custo fixo vale no mês corrente.
 *
 * Isto era decidido em dois lugares com regras diferentes: o "Total mensal"
 * somava `amount` (a estimativa cadastrada) enquanto a linha da tabela já
 * sugeria o valor da última vez que o custo foi lançado. O total mostrava
 * então um número que não aparecia em lugar nenhum da lista — a Água entrava
 * por R$ 450,00 na soma enquanto a linha oferecia R$ 526,47 — e não havia como
 * conferir o total olhando a tela.
 *
 * A ordem: o que já foi lançado no mês vale pelo que foi lançado; um estimado
 * em aberto vale a última conta de verdade, que prevê o mês melhor que uma
 * estimativa parada; na falta das duas, o valor cadastrado.
 */
export function fixedCostMonthAmount(
  cost: CustoParaConta,
  bySource: ReadonlyMap<string, LancamentoParaConta>,
  currentMonthKey: string
) {
  const lancado = bySource.get(fixedCostExpenseSource(cost.id, currentMonthKey));
  if (lancado) return toCurrencyNumber(lancado.amount);

  if (cost.kind === "estimated") {
    const ultimo = getLastLaunchedEstimatedAmount(cost.id, bySource);
    if (ultimo > 0) return ultimo;
  }

  return toCurrencyNumber(cost.amount);
}
