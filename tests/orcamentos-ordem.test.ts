import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ORDENS_DE_ORCAMENTOS,
  ordenarOrcamentos,
  type OrdemDeOrcamentos,
} from "@/lib/quotes/ordem";
import type { QuoteStatus } from "@/lib/quotes/types";
import { proximaOrdem } from "@/lib/utils/ordem";

const orcamento = (
  id: string,
  dia: string,
  total_amount: number,
  status: QuoteStatus
) => ({ id, created_at: `2026-12-${dia}T12:00:00+00:00`, total_amount, status });

const orcamentos = [
  orcamento("a", "05", 900, "expirado"),
  orcamento("b", "20", 300, "pendente"),
  orcamento("c", "28", 1500, "aprovado"),
  orcamento("d", "10", 900, "pendente"),
];
const ids = (ordem: OrdemDeOrcamentos) =>
  ordenarOrcamentos(orcamentos, ordem)
    .map((item) => item.id)
    .join("");

test("data traz o mais novo primeiro", () => {
  assert.equal(ids("data"), "cbda");
});

test("valor vai do maior para o menor, e o empate fica com o mais novo", () => {
  assert.equal(ids("valor"), "cdab");
});

test("pendentes ficam em cima, sem esconder os outros", () => {
  assert.equal(ids("pendentes"), "bdca");
});

test("ordenar não mexe na lista original", () => {
  ids("valor");
  assert.equal(orcamentos.map((item) => item.id).join(""), "abcd");
});

test("o botão passa pelas três e volta à data", () => {
  assert.equal(proximaOrdem(ORDENS_DE_ORCAMENTOS, "data"), "valor");
  assert.equal(proximaOrdem(ORDENS_DE_ORCAMENTOS, "valor"), "pendentes");
  assert.equal(proximaOrdem(ORDENS_DE_ORCAMENTOS, "pendentes"), "data");
});
