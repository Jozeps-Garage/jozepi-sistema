import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  comValorMinimo,
  outrasCondicoes,
  valorMinimoDe,
} from "../src/lib/whatsapp/conditions.ts";

test("sem condição nenhuma não há corte", () => {
  assert.equal(valorMinimoDe({}), null);
  assert.equal(valorMinimoDe(null), null);
  assert.equal(valorMinimoDe(undefined), null);
});

test("lê o corte gravado como número", () => {
  assert.equal(valorMinimoDe({ valor_minimo: 150 }), 150);
});

test("lê o corte gravado como texto, que é como o JSONB às vezes volta", () => {
  assert.equal(valorMinimoDe({ valor_minimo: "150" }), 150);
});

test("zero e negativo não são corte: o banco guardaria, mas não filtraria nada", () => {
  assert.equal(valorMinimoDe({ valor_minimo: 0 }), null);
  assert.equal(valorMinimoDe({ valor_minimo: -10 }), null);
});

test("lixo no campo não vira corte", () => {
  assert.equal(valorMinimoDe({ valor_minimo: "abc" }), null);
  assert.equal(valorMinimoDe({ valor_minimo: null }), null);
});

test("gravar o corte preserva as outras regras", () => {
  const antes = { categorias: ["estetica"], dias_semana: [1, 2, 3] };
  const depois = comValorMinimo(antes, 150);
  assert.deepEqual(depois, {
    categorias: ["estetica"],
    dias_semana: [1, 2, 3],
    valor_minimo: 150,
  });
});

test("tirar o corte não leva as outras regras junto", () => {
  // Se levasse, o fluxo passaria a enviar para quem a oficina tinha excluído.
  const antes = { categorias: ["estetica"], valor_minimo: 150 };
  assert.deepEqual(comValorMinimo(antes, null), { categorias: ["estetica"] });
});

test("sem valor a chave sai fora, em vez de ir a zero", () => {
  assert.deepEqual(comValorMinimo({ valor_minimo: 150 }, null), {});
  assert.deepEqual(comValorMinimo({ valor_minimo: 150 }, 0), {});
});

test("gravar não altera o objeto original", () => {
  const antes = { valor_minimo: 150 };
  comValorMinimo(antes, 300);
  assert.deepEqual(antes, { valor_minimo: 150 });
});

test("trocar o corte não duplica a chave", () => {
  assert.deepEqual(comValorMinimo({ valor_minimo: 150 }, 300), {
    valor_minimo: 300,
  });
});

test("as outras regras são listadas para aviso, sem o corte", () => {
  assert.deepEqual(
    outrasCondicoes({ valor_minimo: 150, categorias: ["estetica"] }),
    ["categorias"]
  );
  assert.deepEqual(outrasCondicoes({ valor_minimo: 150 }), []);
  assert.deepEqual(outrasCondicoes(null), []);
});
