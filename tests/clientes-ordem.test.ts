import assert from "node:assert/strict";
import { test } from "node:test";
import { ORDENS_DE_CLIENTES, ordenarClientes } from "@/lib/clients/ordem";
import { proximaOrdem } from "@/lib/utils/ordem";

const clientes = [
  { id: "1", name: "Vinicius", created_at: "2026-07-03T12:00:00+00:00" },
  { id: "2", name: "Átila", created_at: "2026-12-01T12:00:00+00:00" },
  { id: "3", name: "bruno", created_at: "2026-06-20T12:00:00+00:00" },
  { id: "4", name: "Ana", created_at: "2026-06-20T12:00:00+00:00" },
];
const ultimo = new Map([
  ["1", "2026-12-10"],
  ["3", "2026-07-01"],
]);
const nomes = (ordem: Parameters<typeof ordenarClientes>[1]) =>
  ordenarClientes(clientes, ordem, ultimo).map((cliente) => cliente.name);

test("nome vai de A a Z sem ligar para acento nem maiúscula", () => {
  assert.deepEqual(nomes("nome"), ["Ana", "Átila", "bruno", "Vinicius"]);
});

test("último serviço traz o mais recente e deixa quem nunca veio no fim", () => {
  assert.deepEqual(nomes("servico"), ["Vinicius", "bruno", "Ana", "Átila"]);
});

test("cliente desde traz o mais novo, e o empate vai pelo nome", () => {
  assert.deepEqual(nomes("desde"), ["Átila", "Vinicius", "Ana", "bruno"]);
});

test("ordenar não mexe na lista original", () => {
  const antes = clientes.map((cliente) => cliente.id);
  nomes("desde");
  assert.deepEqual(clientes.map((cliente) => cliente.id), antes);
});

test("o botão passa pelas três ordens e volta ao nome", () => {
  assert.equal(proximaOrdem(ORDENS_DE_CLIENTES, "nome"), "servico");
  assert.equal(proximaOrdem(ORDENS_DE_CLIENTES, "servico"), "desde");
  assert.equal(proximaOrdem(ORDENS_DE_CLIENTES, "desde"), "nome");
});
