import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  casar,
  casarServicos,
  ditadoVazio,
  interpretarResposta,
  normalizar,
} from "../src/lib/agenda/ditado.ts";

const CATALOGO = [
  { id: "s1", nome: "Lavagem Manutenção" },
  { id: "s2", nome: "Polimento Técnico" },
  { id: "s3", nome: "Polimento Comercial" },
  { id: "s4", nome: "Higienização interna" },
  { id: "s5", nome: "Selante" },
];

test("normalizar tira acento e caixa", () => {
  assert.equal(normalizar("  Higienização   INTERNA "), "higienizacao interna");
});

test("acha o serviço mesmo sem acento e em minúscula", () => {
  const c = casar("higienizacao interna", CATALOGO);
  assert.equal(c.achado?.id, "s4");
  assert.equal(c.como, "exato");
});

test("sem acento ainda é o mesmo nome, logo casamento exato", () => {
  const c = casar("polimento tecnico", CATALOGO);
  assert.equal(c.achado?.id, "s2");
  assert.equal(c.como, "exato");
});

test("nome pela metade acha, e avisa que foi parcial", () => {
  // Quem dita costuma encurtar: "higienização" por "Higienização interna".
  const c = casar("higienizacao", CATALOGO);
  assert.equal(c.achado?.id, "s4");
  assert.equal(c.como, "parcial");
});

test("palavras fora de ordem ainda encontram", () => {
  const c = casar("manutencao lavagem", CATALOGO);
  assert.equal(c.achado?.id, "s1");
  assert.equal(c.como, "parcial");
});

test("não inventa serviço quando não existe", () => {
  const c = casar("martelinho de ouro", CATALOGO);
  assert.equal(c.achado, null);
  assert.equal(c.como, "nenhum");
  // A tela precisa do que foi dito para poder mostrar "não achei isto".
  assert.equal(c.procurado, "martelinho de ouro");
});

test("entre dois polimentos, o exato ganha do parcial", () => {
  assert.equal(casar("Polimento Comercial", CATALOGO).achado?.id, "s3");
});

test("falar o mesmo serviço duas vezes não agenda dois", () => {
  const r = casarServicos(["selante", "Selante"], CATALOGO);
  assert.equal(r.length, 1);
  assert.equal(r[0].achado?.id, "s5");
});

test("os serviços não encontrados voltam na lista, para a tela avisar", () => {
  const r = casarServicos(["polimento tecnico", "enceramento"], CATALOGO);
  assert.equal(r.length, 2);
  assert.equal(r[0].achado?.id, "s2");
  assert.equal(r[1].achado, null);
  assert.equal(r[1].procurado, "enceramento");
});

test("nome que vale para dois serviços não escolhe por ele", () => {
  const c = casar("polimento", CATALOGO);
  assert.equal(c.achado, null);
  assert.deepEqual(c.empatados.map((s) => s.id), ["s2", "s3"]);
  assert.deepEqual(casar("polimento tecnico", CATALOGO).empatados, []);
});

test("saída e valor chegam nos próprios campos", () => {
  const r = interpretarResposta({
    hora: "13:00",
    data_fim: "2026-12-31",
    hora_fim: "08:00",
    valor: 650,
  });
  assert.equal(r.dataFim, "2026-12-31");
  assert.equal(r.horaFim, "08:00");
  assert.equal(r.valor, 650);
});

test("valor que não é preço é descartado", () => {
  for (const valor of ["150", 0, -10, Number.NaN, null, undefined]) {
    assert.equal(interpretarResposta({ valor }).valor, null);
  }
});

test("frase que não disse nada útil não abre formulário", () => {
  assert.equal(ditadoVazio(interpretarResposta({ observacao: "oi" })), true);
  assert.equal(ditadoVazio(interpretarResposta({ hora: "10:00" })), false);
});

test("hora fora do formato é descartada em vez de virar lixo", () => {
  assert.equal(interpretarResposta({ hora: "25:00" }).hora, null);
  assert.equal(interpretarResposta({ hora: "14h" }).hora, null);
  assert.equal(interpretarResposta({ hora: "14:30" }).hora, "14:30");
});

test("data fora do formato é descartada", () => {
  assert.equal(interpretarResposta({ data: "amanhã" }).data, null);
  assert.equal(interpretarResposta({ data: "2026-12-28" }).data, "2026-12-28");
});

test("a placa chega limpa e em maiúscula", () => {
  assert.equal(interpretarResposta({ placa: " abc-1d23 " }).placa, "ABC1D23");
});

test("o que a frase não disse vira null, não string vazia", () => {
  const r = interpretarResposta({ cliente: "  ", veiculo: "null", observacao: "" });
  assert.equal(r.cliente, null);
  assert.equal(r.veiculo, null);
  assert.equal(r.observacao, null);
});

test("resposta quebrada não derruba: vira um rascunho vazio", () => {
  const r = interpretarResposta(null);
  assert.deepEqual(r.servicos, []);
  assert.equal(r.cliente, null);
});

test("meia frase ainda vale: o que veio é aproveitado", () => {
  // "polimento do Civic" sem data nem hora continua poupando digitação.
  const r = interpretarResposta({ veiculo: "Civic", servicos: ["polimento"] });
  assert.equal(r.veiculo, "Civic");
  assert.deepEqual(r.servicos, ["polimento"]);
  assert.equal(r.data, null);
});
