import assert from "node:assert/strict";
import { test } from "node:test";
import {
  filtrarPorSituacao,
  opcoesDeFiltro,
  textoDeListaVazia,
} from "@/lib/quotes/filtro";
import type { QuoteStatus } from "@/lib/quotes/types";

const lista = (...situacoes: QuoteStatus[]) =>
  situacoes.map((status, indice) => ({ id: String(indice), status }));

const resumo = (opcoes: ReturnType<typeof opcoesDeFiltro>) =>
  opcoes.map(({ value, quantos }) => `${value} ${quantos}`);

const todos = lista("pendente", "expirado", "pendente", "aprovado");

test("mostra só as situações que existem, com a quantidade de cada uma", () => {
  assert.deepEqual(resumo(opcoesDeFiltro(todos, todos, "todos")), [
    "todos 4",
    "pendente 2",
    "aprovado 1",
    "expirado 1",
  ]);
});

test("a busca muda as quantidades, não os botões", () => {
  assert.deepEqual(resumo(opcoesDeFiltro(todos, todos.slice(0, 1), "todos")), [
    "todos 1",
    "pendente 1",
    "aprovado 0",
    "expirado 0",
  ]);
});

test("com uma situação só não há filtro, nem com a lista vazia", () => {
  const iguais = lista("pendente", "pendente");
  assert.deepEqual(opcoesDeFiltro(iguais, iguais, "todos"), []);
  assert.deepEqual(opcoesDeFiltro([], [], "todos"), []);
});

test("o botão escolhido não some quando a situação dele esvazia", () => {
  const depois = lista("pendente", "pendente");
  assert.deepEqual(resumo(opcoesDeFiltro(depois, depois, "aprovado")), [
    "todos 2",
    "pendente 2",
    "aprovado 0",
  ]);
});

test("filtra pela situação e mantém a ordem", () => {
  assert.deepEqual(
    filtrarPorSituacao(todos, "pendente").map((item) => item.id),
    ["0", "2"]
  );
  assert.equal(filtrarPorSituacao(todos, "todos").length, 4);
});

test("a lista vazia diz por quê", () => {
  assert.equal(textoDeListaVazia("aprovado", ""), "Nenhum orçamento em Aprovados.");
  assert.equal(
    textoDeListaVazia("pendente", " fusca "),
    "Nada encontrado para “fusca” em Pendentes."
  );
  assert.equal(textoDeListaVazia("todos", "fusca"), "Nada encontrado para “fusca”.");
});
