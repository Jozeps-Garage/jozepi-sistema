import assert from "node:assert/strict";
import { test } from "node:test";
import {
  aoDigitarNome,
  destinoDaLinha,
  produtoDeMesmoNome,
  sugerirProdutos,
  type LinhaDaNota,
} from "@/lib/products/linha-da-nota";

const produtos = [
  { id: "perl", name: "Perl Carpro" },
  { id: "vfloc", name: "V-Floc Shampoo" },
  { id: "boina", name: "Boina de lã" },
];

function linha(patch: Partial<LinhaDaNota> = {}): LinhaDaNota {
  return { description: "", productId: "", ...patch };
}

test("o nome da nota acha o produto sem ligar para acento nem maiúscula", () => {
  assert.equal(produtoDeMesmoNome("PERL CarPro", produtos)?.id, "perl");
  assert.equal(produtoDeMesmoNome("BOINA DE LA", produtos)?.id, "boina");
  assert.equal(produtoDeMesmoNome("Perl", produtos), null);
  assert.equal(produtoDeMesmoNome("  ", produtos), null);
});

test("dois produtos com o mesmo nome não são escolhidos no palpite", () => {
  const repetidos = [...produtos, { id: "perl2", name: "PERL CARPRO" }];
  assert.equal(produtoDeMesmoNome("Perl Carpro", repetidos), null);
});

test("descrição comprida da nota sugere o produto de nome curto, sem ligar", () => {
  const texto = "SHAMPOO AUTOMOTIVO NEUTRO V-FLOC 1,5L VONIXX";
  assert.equal(sugerirProdutos(texto, produtos)[0]?.id, "vfloc");
  assert.equal(destinoDaLinha(aoDigitarNome(linha(), texto, produtos), produtos), "fora");
});

test("medida em comum não vira sugestão", () => {
  assert.deepEqual(
    sugerirProdutos("Cera 500ml", [{ id: "a", name: "Removedor 500ml" }]),
    []
  );
});

test("corrigir o nome de um produto novo não o tira do estoque", () => {
  const nova = linha({ description: "Reveladoer", novoTipo: "liquido" });
  const corrigida = aoDigitarNome(nova, "Revelador", produtos);
  assert.equal(corrigida.novoTipo, "liquido");
  assert.equal(destinoDaLinha(corrigida, produtos), "novo");
});

test("produto novo com nome que já existe usa o que existe", () => {
  const nova = linha({ description: "Perl", novoTipo: "liquido" });
  const igual = aoDigitarNome(nova, "Perl Carpro", produtos);
  assert.equal(igual.productId, "perl");
  assert.equal(igual.novoTipo, undefined);
});

test("trocar o nome de um produto escolhido solta a ligação e aparece", () => {
  const escolhida = linha({ description: "Perl Carpro", productId: "perl" });
  assert.equal(destinoDaLinha(escolhida, produtos), "entra");
  const outra = aoDigitarNome(escolhida, "Escova nova", produtos);
  assert.equal(outra.productId, "");
  assert.equal(destinoDaLinha(outra, produtos), "fora");
});

test("linha que já entrou não vira serviço quando o texto muda", () => {
  const entrou = linha({ description: "Perl Carpro", productId: "perl", stockApplied: true });
  const mudada = aoDigitarNome(entrou, "Perl 1L", produtos);
  assert.equal(destinoDaLinha(mudada, produtos), "jaEntrou");
});

test("serviço continua serviço até o campo ser limpo", () => {
  const servico = linha({ description: "Mão de obra", stockApplied: true });
  assert.equal(destinoDaLinha(aoDigitarNome(servico, "Mão de obra pintura", produtos), produtos), "servico");
  assert.equal(destinoDaLinha(aoDigitarNome(servico, "", produtos), produtos), "vazia");
});

test("produto apagado do estoque deixa a linha de fora", () => {
  assert.equal(destinoDaLinha(linha({ description: "X", productId: "sumiu" }), produtos), "fora");
});
