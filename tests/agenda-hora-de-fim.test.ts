import { strict as assert } from "node:assert";
import { test } from "node:test";
import { horaDeFim } from "../src/lib/agenda/ditado.ts";

const GRADE = Array.from({ length: 24 }, (_, i) => {
  const minutos = 7 * 60 + i * 30;
  return `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${minutos % 60 ? "30" : "00"}`;
});

test("soma a duração de todos os serviços", () => {
  assert.equal(horaDeFim("09:00", [120], GRADE), "11:00");
  assert.equal(horaDeFim("09:00", [120, 150], GRADE), "13:30");
});

test("arredonda para o próximo horário da grade", () => {
  assert.equal(horaDeFim("09:00", [100], GRADE), "11:00");
  assert.equal(horaDeFim("09:15", [60], GRADE), "10:30");
});

test("fica vazio quando passa do fim do dia", () => {
  assert.equal(horaDeFim("16:00", [240], GRADE), "");
});

test("fica vazio quando falta começo, serviço ou duração", () => {
  assert.equal(horaDeFim("", [120], GRADE), "");
  assert.equal(horaDeFim("09:00", [], GRADE), "");
  assert.equal(horaDeFim("09:00", [120, null], GRADE), "");
  assert.equal(horaDeFim("09:00", [0], GRADE), "");
});
