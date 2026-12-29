import assert from "node:assert/strict";
import { test } from "node:test";
import { caixaPorMes, quandoNaAgenda, ultimosMeses } from "@/lib/dashboard/regras";

const lancamento = (
  type: string,
  amount: number | string,
  transaction_date: string,
  effective_date: string | null = null
) => ({ type, amount, transaction_date, effective_date });

test("os seis meses terminam no atual e atravessam o ano", () => {
  assert.deepEqual(ultimosMeses(2027, 2, 6), [
    "2026-09",
    "2026-10",
    "2026-11",
    "2026-12",
    "2027-01",
    "2027-02",
  ]);
});

test("o caixa conta pelo dia do pagamento, e pelo do lançamento sem ele", () => {
  const [nov, dez] = caixaPorMes(
    [
      lancamento("receita", "100.50", "2026-11-30", "2026-12-01"),
      lancamento("receita", 50, "2026-11-10"),
      lancamento("despesa", 30, "2026-12-05", "2026-12-31"),
      lancamento("receita", 999, "2026-10-31"),
      lancamento("receita", 999, "2026-12-20", "2027-01-02"),
    ],
    ["2026-11", "2026-12"]
  );
  assert.deepEqual([nov.revenue, nov.expense], [50, 0]);
  assert.deepEqual([dez.revenue, dez.expense], [100.5, 30]);
  assert.equal(dez.label, "dez");
});

const carro = (inicio: string, fim: string | null) => ({
  scheduled_date: inicio,
  scheduled_end_date: fim,
  scheduled_start: "13:00:00",
  scheduled_end: "08:00:00",
});

test("quem chega hoje ou depois mostra a hora da chegada", () => {
  assert.deepEqual(quandoNaAgenda(carro("2026-12-29", "2026-12-30"), "2026-12-29"), {
    dia: "Hoje",
    hora: "13:00",
    hoje: true,
  });
  assert.deepEqual(quandoNaAgenda(carro("2027-01-04", null), "2026-12-29"), {
    dia: "Seg 4",
    hora: "13:00",
    hoje: false,
  });
});

test("quem já está na loja mostra quando sai", () => {
  assert.deepEqual(quandoNaAgenda(carro("2026-12-28", "2026-12-29"), "2026-12-29"), {
    dia: "Na loja",
    hora: "sai 08:00",
    hoje: true,
  });
  assert.equal(
    quandoNaAgenda(carro("2026-12-28", "2026-12-31"), "2026-12-29").hora,
    "até qui 31"
  );
});
