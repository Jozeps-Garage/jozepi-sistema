import assert from "node:assert/strict";
import { test } from "node:test";
import {
  horariosDeSaida,
  janelaDoDia,
  moverChegada,
  saidaDepoisDaChegada,
  semVaga,
  vagasOcupadas,
} from "@/lib/agenda/ocupacao";

/** O caso contado pelo dono: chega 13h, sai 8h do dia seguinte. */
const pernoite = {
  id: "a",
  date: "2026-12-16",
  endDate: "2026-12-17",
  startTime: "13:00",
  endTime: "08:00",
};

test("quem dorme na loja ocupa a tarde de um dia e o começo do outro", () => {
  assert.deepEqual(janelaDoDia(pernoite, "2026-12-16"), ["13:00", "19:00"]);
  assert.deepEqual(janelaDoDia(pernoite, "2026-12-17"), ["07:00", "08:00"]);
  assert.equal(vagasOcupadas([pernoite], "2026-12-16", "12:30"), 0);
  assert.equal(vagasOcupadas([pernoite], "2026-12-16", "13:00"), 1);
  assert.equal(vagasOcupadas([pernoite], "2026-12-16", "18:30"), 1);
  assert.equal(vagasOcupadas([pernoite], "2026-12-17", "07:30"), 1);
  assert.equal(vagasOcupadas([pernoite], "2026-12-17", "08:00"), 0);
  assert.equal(vagasOcupadas([pernoite], "2026-12-18", "07:00"), 0);
});

test("dia do meio fica ocupado inteiro", () => {
  const longo = { ...pernoite, endDate: "2026-12-18" };
  assert.deepEqual(janelaDoDia(longo, "2026-12-17"), ["07:00", "19:00"]);
});

test("a manhã cheia do dia da chegada não impede sair na manhã seguinte", () => {
  const manhaCheia = {
    id: "b",
    date: "2026-12-16",
    endDate: "2026-12-16",
    startTime: "07:00",
    endTime: "12:00",
  };
  assert.equal(semVaga([manhaCheia], pernoite, 1), false);
});

test("falta de vaga no dia da saída é percebida", () => {
  const cedo = {
    id: "c",
    date: "2026-12-17",
    endDate: "2026-12-17",
    startTime: "07:00",
    endTime: "09:00",
  };
  assert.equal(semVaga([cedo], pernoite, 1), true);
  assert.equal(semVaga([cedo], pernoite, 2), false);
  // Editando o próprio agendamento, ele não disputa vaga consigo mesmo.
  assert.equal(semVaga([cedo], pernoite, 1, "c"), false);
});

test("a saída só precisa ser mais tarde quando é no mesmo dia", () => {
  assert.equal(saidaDepoisDaChegada(pernoite), true);
  assert.equal(saidaDepoisDaChegada({ ...pernoite, endDate: "2026-12-16" }), false);
  assert.equal(saidaDepoisDaChegada({ ...pernoite, endDate: "2026-12-15" }), false);
  assert.equal(horariosDeSaida.at(-1), "19:00");
});

test("mudar o dia da chegada leva a saída junto", () => {
  assert.deepEqual(moverChegada("2026-12-16", "2026-12-17", "2026-12-31"), {
    date: "2026-12-31",
    endDate: "2027-01-01",
  });
  assert.deepEqual(moverChegada("2026-12-16", "2026-12-16", "2026-12-10"), {
    date: "2026-12-10",
    endDate: "2026-12-10",
  });
});
