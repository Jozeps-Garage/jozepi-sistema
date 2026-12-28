import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  aplicar,
  clienteDaFrase,
  completarSozinho,
  pedacoAtual,
  sugerir,
  type Candidato,
} from "../src/lib/agenda/sugestoes.ts";

const CLIENTES: Candidato[] = [
  { id: "c1", nome: "Adriana Souza", tipo: "cliente" },
  { id: "c2", nome: "Adriano Lima", tipo: "cliente" },
  { id: "c3", nome: "Juliano Camilo", tipo: "cliente" },
];

const VEICULOS: Candidato[] = [
  { id: "v1", nome: "Toyota Corolla", tipo: "veiculo", donoId: "c1" },
  { id: "v2", nome: "Honda Civic", tipo: "veiculo", donoId: "c3" },
];

const SERVICOS: Candidato[] = [
  { id: "s1", nome: "Lavagem Manutenção", tipo: "servico" },
  { id: "s2", nome: "Lavagem Técnica", tipo: "servico" },
  { id: "s3", nome: "Polimento Técnico", tipo: "servico" },
];

const CADASTRO = { clientes: CLIENTES, veiculos: VEICULOS, servicos: SERVICOS };

test("o pedaço atual é o que vem depois da última vírgula", () => {
  const p = pedacoAtual("Adriana Souza, Corolla, lav");
  assert.equal(p.termo, "lav");
  assert.equal(p.indice, 2);
});

test("sem vírgula, o pedaço é a frase toda e é o primeiro", () => {
  const p = pedacoAtual("adri");
  assert.equal(p.termo, "adri");
  assert.equal(p.indice, 0);
});

test("o primeiro pedaço sugere cliente, não serviço", () => {
  const s = sugerir("lav", CADASTRO);
  // "lav" casaria com duas lavagens, mas no lugar do nome não serve.
  assert.deepEqual(s, []);
});

test("sugere os clientes que começam com o que foi digitado", () => {
  const s = sugerir("adri", CADASTRO);
  assert.deepEqual(s.map((x) => x.id), ["c1", "c2"]);
  assert.equal(s[0].tipo, "cliente");
});

test("uma letra só não abre sugestão", () => {
  assert.deepEqual(sugerir("a", CADASTRO), []);
});

test("depois da vírgula sugere serviço", () => {
  const s = sugerir("Adriana Souza, lav", CADASTRO);
  assert.deepEqual(s.map((x) => x.id), ["s1", "s2"]);
});

test("sugere o carro do cliente da frase, e só dele", () => {
  const s = sugerir("Adriana Souza, coro", CADASTRO);
  assert.deepEqual(s.map((x) => x.id), ["v1"]);
});

test("não oferece o carro de outro cliente", () => {
  // O Civic é do Juliano; a frase é da Adriana.
  const s = sugerir("Adriana Souza, civ", CADASTRO);
  assert.deepEqual(s, []);
});

test("quem começa com o termo vem antes de quem só contém", () => {
  const s = sugerir("Adriana Souza, tecnica", CADASTRO);
  assert.equal(s[0].id, "s2");
  assert.equal(s[0].peso, 1);
});

test("serviço já escrito não é sugerido de novo", () => {
  const s = sugerir("Adriana Souza, Lavagem Técnica, lav", CADASTRO);
  assert.deepEqual(s.map((x) => x.id), ["s1"]);
});

test("o cliente da frase sai do primeiro pedaço", () => {
  assert.equal(clienteDaFrase("Adriana Souza, lav", CLIENTES)?.id, "c1");
  assert.equal(clienteDaFrase("ninguém, lav", CLIENTES), null);
});

test("o cinza completa o resto da palavra", () => {
  const s = sugerir("adri", CADASTRO);
  assert.equal(completarSozinho("adri", s), "ana Souza");
});

test("o cinza devolve o acento do cadastro, não o que foi digitado", () => {
  const s = sugerir("Adriana Souza, lavagem tec", CADASTRO);
  assert.equal(completarSozinho("Adriana Souza, lavagem tec", s), "nica");
});

test("não completa quando o nome só contém o termo no meio", () => {
  const s = sugerir("Adriana Souza, tecnica", CADASTRO);
  assert.equal(completarSozinho("Adriana Souza, tecnica", s), "");
});

test("escolher troca o pedaço e já abre o próximo", () => {
  assert.equal(aplicar("adri", CLIENTES[0]), "Adriana Souza, ");
});

test("escolher no meio da frase não mexe no que já estava", () => {
  assert.equal(
    aplicar("Adriana Souza, lav", SERVICOS[1]),
    "Adriana Souza, Lavagem Técnica, "
  );
});
