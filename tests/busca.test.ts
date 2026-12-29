import assert from "node:assert/strict";
import { test } from "node:test";
import {
  combinaComBusca,
  dataParaBusca,
  valorParaBusca,
} from "../src/lib/utils/busca.ts";

const linha = [
  "Tobias Negri Pelissari",
  "Lavagem Técnica, Cristalização dos Vidros",
  "Sportage - JBR2I05",
  "Concluído",
  dataParaBusca("2026-12-16"),
  valorParaBusca(1140),
];
const acha = (busca: string) => combinaComBusca(linha, busca);

test("campo vazio ou só com espaço mostra tudo", () => {
  assert.ok(acha(""));
  assert.ok(acha("   "));
});

test("ignora acento e maiúscula", () => {
  assert.ok(acha("CRISTALIZACAO"));
  assert.ok(acha("concluido"));
});

test("palavras em qualquer ordem, e todas precisam aparecer", () => {
  assert.ok(acha("sportage tobias"));
  assert.ok(!acha("sportage adriana"));
});

test("acha por placa, data e mês", () => {
  assert.ok(acha("jbr2i05"));
  assert.ok(acha("16/12"));
  assert.ok(acha("dezembro"));
  assert.ok(!acha("17/12"));
});

test("acha o valor do jeito que se digita", () => {
  for (const jeito of ["1140", "1.140", "1140,00", "R$ 1.140,00"]) {
    assert.ok(acha(jeito), jeito);
  }
});

test("campo que falta não atrapalha", () => {
  assert.equal(dataParaBusca(null), "");
  assert.ok(combinaComBusca([null, undefined, "Adriana"], "adriana"));
});
