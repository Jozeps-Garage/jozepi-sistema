import assert from "node:assert/strict";
import { test } from "node:test";
import { lerAliquota, lerCapacidade, lerCodigoNacional } from "@/lib/settings";
import { telefoneDoWhatsapp } from "@/lib/utils/masks";

test("quantos carros: inteiro de 1 em diante, e em branco não vira 1", () => {
  assert.equal(lerCapacidade(" 3 "), 3);
  assert.equal(lerCapacidade(""), null);
  assert.equal(lerCapacidade("0"), null);
  assert.equal(lerCapacidade("2,5"), null);
  assert.equal(lerCapacidade("-1"), null);
});

test("alíquota com vírgula, ponto ou %, de 0 a 100", () => {
  assert.deepEqual(lerAliquota("2,5"), { valor: 2.5 });
  assert.deepEqual(lerAliquota("2.00%"), { valor: 2 });
  assert.deepEqual(lerAliquota("0"), { valor: 0 });
  assert.deepEqual(lerAliquota("  "), { valor: null });
  assert.ok("erro" in lerAliquota("101"));
  assert.ok("erro" in lerAliquota("dois"));
});

test("o número do WhatsApp aparece como se lê", () => {
  assert.equal(telefoneDoWhatsapp("5511987654321"), "(11) 98765-4321");
  assert.equal(telefoneDoWhatsapp("551187654321"), "(11) 8765-4321");
  assert.equal(telefoneDoWhatsapp("351912345678"), "+351912345678");
});

test("código nacional tem 6 números, e 5 não é completado por conta própria", () => {
  assert.deepEqual(lerCodigoNacional("140101"), { valor: "140101" });
  assert.deepEqual(lerCodigoNacional("14.01.01"), { valor: "140101" });
  assert.deepEqual(lerCodigoNacional(" "), { valor: null });
  assert.ok("erro" in lerCodigoNacional("14011"));
  assert.ok("erro" in lerCodigoNacional("1401010"));
  assert.ok("erro" in lerCodigoNacional("14010a"));
});
