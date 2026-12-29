import assert from "node:assert/strict";
import { test } from "node:test";
import {
  comExemplos,
  conferir,
  decompor,
  finalidadeVisivel,
  gatilhoDe,
  novoRascunho,
  rascunhoDe,
  resumoDoEnvio,
  trocarGatilho,
  type Flow,
  type Rascunho,
} from "@/lib/whatsapp/mensagens";

const lembrete: Flow = {
  id: "1",
  event: "lembrete_vespera",
  name: "Lembrar do horário",
  body: "Oi {{cliente}}, amanhã às {{hora}}.",
  active: true,
  offset_minutes: 1440,
  conditions: {},
};

function dados(rascunho: Rascunho) {
  const conferido = conferir(rascunho);
  assert.ok("dados" in conferido, "erro" in conferido ? conferido.erro : "");
  return conferido.dados;
}

function erro(rascunho: Rascunho) {
  const conferido = conferir(rascunho);
  assert.ok("erro" in conferido, "devia ter barrado");
  return conferido.erro;
}

test("abrir e salvar sem mexer não muda nada", () => {
  const flow = { ...lembrete, conditions: { valor_minimo: 199.9, dias_semana: [1, 2] } };
  const { id, ...esperado } = flow;
  assert.equal(id, "1");
  assert.deepEqual(dados(rascunhoDe(flow)), esperado);
});

test("24 horas continua 24 horas enquanto se digita, e vai como 1440 minutos", () => {
  const rascunho: Rascunho = { ...rascunhoDe(lembrete), quantidade: "24", unidade: "horas" };
  assert.equal(rascunho.quantidade, "24");
  assert.equal(dados(rascunho).offset_minutes, 1440);
});

test("prazo em branco, quebrado ou acima de um ano é barrado", () => {
  const base = rascunhoDe(lembrete);
  assert.match(erro({ ...base, quantidade: "" }), /quanto tempo/);
  assert.match(erro({ ...base, quantidade: "1,5" }), /quanto tempo/);
  assert.match(erro({ ...base, quantidade: "366", unidade: "dias" }), /365 dias/);
  assert.equal(dados({ ...base, quantidade: "365", unidade: "dias" }).offset_minutes, 525600);
});

test("mensagem que sai na hora não tem prazo, digitado ou não", () => {
  assert.equal(dados({ ...novoRascunho(), quantidade: "" }).offset_minutes, 0);
});

test("valor mínimo aceita como se escreve e barra o que não entende", () => {
  const base = rascunhoDe(lembrete);
  const minimo = (texto: string) => dados({ ...base, minimo: texto }).conditions.valor_minimo;
  assert.equal(minimo("200"), 200);
  assert.equal(minimo("1.200"), 1200);
  assert.equal(minimo("1.200,50"), 1200.5);
  assert.equal(minimo("R$ 199,90"), 199.9);
  assert.equal(minimo(""), undefined);
  assert.match(erro({ ...base, minimo: "duzentos" }), /valor mínimo/);
  assert.match(erro({ ...base, minimo: "12.34" }), /valor mínimo/);
});

test("trocar o gatilho leva junto o nome e o texto que ninguém mexeu", () => {
  const nova = trocarGatilho(novoRascunho("agendamento_criado"), "manutencao");
  assert.equal(nova.body, gatilhoDe("manutencao").padrao);
  assert.equal(nova.name, "Chamar o cliente de volta");
  assert.deepEqual([nova.quantidade, nova.unidade], ["90", "dias"]);
});

test("trocar o gatilho não apaga o que a pessoa escreveu", () => {
  const minha = { ...novoRascunho(), name: "Minha", body: "Meu texto" };
  const nova = trocarGatilho(minha, "pos_servico");
  assert.deepEqual([nova.name, nova.body], ["Minha", "Meu texto"]);
});

test("nome e texto são obrigatórios", () => {
  assert.match(erro({ ...novoRascunho(), name: "  " }), /para que serve/);
  assert.match(erro({ ...novoRascunho(), body: "  " }), /Escreva/);
});

test("a lista resume quando sai e para quem", () => {
  assert.equal(resumoDoEnvio(lembrete), "Lembrete antes do horário · 1 dia antes");
  const pos: Flow = {
    ...lembrete,
    event: "pos_servico",
    offset_minutes: 120,
    conditions: { valor_minimo: 200 },
  };
  assert.equal(
    resumoDoEnvio(pos).replace(/\s/g, " "),
    "Depois do serviço · 2 horas depois · só acima de R$ 200,00"
  );
  assert.equal(resumoDoEnvio({ ...pos, offset_minutes: 0, conditions: null }), "Depois do serviço · na hora");
});

test("a maior unidade que divide certo", () => {
  assert.deepEqual(decompor(90), { valor: 90, unidade: "minutos" });
  assert.deepEqual(decompor(120), { valor: 2, unidade: "horas" });
  assert.deepEqual(decompor(2880), { valor: 2, unidade: "dias" });
});

test("o nome herdado da tela antiga vira a finalidade do gatilho", () => {
  assert.equal(finalidadeVisivel({ ...lembrete, name: "padrão" }), "Lembrar do horário");
});

test("a prévia troca as marcas por exemplos e some com a que não existe", () => {
  assert.equal(comExemplos("Oi {{cliente}}, {{nada}}às {{hora}}."), "Oi João, às 09:00.");
});
