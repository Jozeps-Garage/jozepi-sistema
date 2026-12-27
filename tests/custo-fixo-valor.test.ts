import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  fixedCostExpenseSource,
  fixedCostMonthAmount,
  getLastLaunchedEstimatedAmount,
} from "../src/lib/finance/fixed-cost-amount.ts";

const MES = "2026-12";

function lancamentos(entradas: [string, string, number][]) {
  return new Map(
    entradas.map(([costId, mes, valor]) => [
      fixedCostExpenseSource(costId, mes),
      { amount: valor },
    ])
  );
}

test("custo já lançado no mês vale o que foi lançado, não o cadastrado", () => {
  const custo = { id: "a", kind: "estimated" as const, amount: 450 };
  const valor = fixedCostMonthAmount(custo, lancamentos([["a", MES, 612.3]]), MES);
  assert.equal(valor, 612.3);
});

test("estimado em aberto vale a última conta de verdade, não a estimativa parada", () => {
  // Era aqui que o total e a linha da tabela discordavam: o total somava 450
  // enquanto a tela oferecia 526,47.
  const custo = { id: "agua", kind: "estimated" as const, amount: 450 };
  const anteriores = lancamentos([
    ["agua", "2026-09", 390 ],
    ["agua", "2026-11", 526.47],
    ["agua", "2026-10", 410 ],
  ]);
  assert.equal(fixedCostMonthAmount(custo, anteriores, MES), 526.47);
});

test("estimado sem nenhum lançamento cai no valor cadastrado", () => {
  const custo = { id: "novo", kind: "estimated" as const, amount: 300 };
  assert.equal(fixedCostMonthAmount(custo, new Map(), MES), 300);
});

test("custo fixo de valor certo não olha histórico", () => {
  const custo = { id: "net", kind: "real" as const, amount: 112.45 };
  const anteriores = lancamentos([["net", "2026-11", 999]]);
  assert.equal(fixedCostMonthAmount(custo, anteriores, MES), 112.45);
});

test("lançamento de outro custo não contamina", () => {
  const custo = { id: "agua", kind: "estimated" as const, amount: 450 };
  const outros = lancamentos([["luz", MES, 800], ["luz", "2026-11", 700]]);
  assert.equal(fixedCostMonthAmount(custo, outros, MES), 450);
});

test("a última conta é a do mês mais recente, não a última inserida", () => {
  const mapa = lancamentos([
    ["agua", "2026-02", 100],
    ["agua", "2026-11", 526.47],
    ["agua", "2026-03", 200],
  ]);
  assert.equal(getLastLaunchedEstimatedAmount("agua", mapa), 526.47);
});

test("valor vindo como texto do banco é lido como número", () => {
  const custo = { id: "a", kind: "real" as const, amount: "117.41" };
  assert.equal(fixedCostMonthAmount(custo, new Map(), MES), 117.41);
});

test("valor nulo não vira NaN no total", () => {
  const custo = { id: "a", kind: "real" as const, amount: null };
  assert.equal(fixedCostMonthAmount(custo, new Map(), MES), 0);
});

test("somar vários custos dá o total mensal", () => {
  const custos = [
    { id: "cel", kind: "real" as const, amount: 117.41 },
    { id: "net", kind: "real" as const, amount: 112.45 },
    { id: "agua", kind: "estimated" as const, amount: 450 },
  ];
  const historico = lancamentos([["agua", "2026-11", 526.47]]);
  const total = custos.reduce(
    (t, c) => t + fixedCostMonthAmount(c, historico, MES),
    0
  );
  assert.equal(Number(total.toFixed(2)), 756.33);
});
