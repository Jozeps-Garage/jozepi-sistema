import { strict as assert } from "node:assert";
import { test } from "node:test";
import { analyzeReports, porQuantidade } from "../src/lib/reports/analysis.ts";
import type { ReportTransactionRow } from "../src/lib/reports/types.ts";

function receita(
  id: string,
  clientId: string | null,
  clientName: string,
  amount: number,
  items: { name: string; quantity: number; subtotal: number }[] = []
): ReportTransactionRow {
  return {
    id,
    type: "receita",
    date: "2026-12-01",
    feitoEm: "2026-12-01",
    pago: true,
    clientId,
    clientName,
    description: items.map((i) => i.name).join(", "),
    category: "Serviços",
    amount,
    sequentialNumber: null,
    items: items.map((i) => ({ ...i, unitPrice: i.subtotal / i.quantity })),
  };
}

function despesa(id: string, amount: number): ReportTransactionRow {
  return {
    id,
    type: "despesa",
    date: "2026-12-01",
    feitoEm: "2026-12-01",
    pago: true,
    clientId: null,
    clientName: "Fornecedor",
    description: "Compra",
    category: "Insumos",
    amount,
    sequentialNumber: null,
    items: [],
  };
}

test("soma a quantidade de cada serviço, não o número de OS", () => {
  const { servicos } = analyzeReports([
    receita("a", "c1", "Adriana", 400, [
      { name: "Lavagem Técnica", quantity: 2, subtotal: 400 },
    ]),
    receita("b", "c2", "Alexandre", 250, [
      { name: "Lavagem Técnica", quantity: 1, subtotal: 250 },
    ]),
  ]);

  assert.equal(servicos.length, 1);
  assert.equal(servicos[0].quantidade, 3);
  assert.equal(servicos[0].receita, 650);
});

test("a despesa não entra em nenhuma das contas", () => {
  const r = analyzeReports([
    receita("a", "c1", "Adriana", 200, [
      { name: "Cera", quantity: 1, subtotal: 200 },
    ]),
    despesa("d", 5000),
  ]);

  assert.equal(r.receitaTotal, 200);
  assert.equal(r.clientes.length, 1);
  assert.equal(r.servicos.length, 1);
});

test("junta o mesmo serviço escrito com caixa diferente, guardando a primeira grafia", () => {
  const { servicos } = analyzeReports([
    receita("a", "c1", "Adriana", 200, [
      { name: "Cera", quantity: 1, subtotal: 200 },
    ]),
    receita("b", "c2", "Alexandre", 200, [
      { name: "  cera ", quantity: 1, subtotal: 200 },
    ]),
  ]);

  assert.equal(servicos.length, 1);
  assert.equal(servicos[0].name, "Cera");
  assert.equal(servicos[0].quantidade, 2);
});

test("receita lançada à mão conta para o cliente e aparece como receita sem serviço", () => {
  const r = analyzeReports([
    receita("a", "c1", "Adriana", 200, [
      { name: "Cera", quantity: 1, subtotal: 200 },
    ]),
    receita("b", null, "Receita manual", 300),
  ]);

  assert.equal(r.receitaTotal, 500);
  assert.equal(r.receitaSemServico, 300);
  assert.equal(r.servicos.reduce((t, s) => t + s.receita, 0), 200);
  assert.equal(r.clientes.length, 2);
});

test("agrupa o mesmo cliente por id, mesmo com o nome escrito diferente", () => {
  const { clientes } = analyzeReports([
    receita("a", "c1", "Adriana", 200),
    receita("b", "c1", "Adriana Silva", 300),
  ]);

  assert.equal(clientes.length, 1);
  assert.equal(clientes[0].receita, 500);
  assert.equal(clientes[0].atendimentos, 2);
});

test("ordena por receita e desempata pelo nome", () => {
  const { servicos } = analyzeReports([
    receita("a", "c1", "A", 400, [
      { name: "Zelante", quantity: 1, subtotal: 200 },
      { name: "Antes", quantity: 1, subtotal: 200 },
      { name: "Caro", quantity: 1, subtotal: 900 },
    ]),
  ]);

  assert.deepEqual(
    servicos.map((s) => s.name),
    ["Caro", "Antes", "Zelante"]
  );
});

test("porQuantidade reordena sem mexer na lista recebida", () => {
  const { servicos } = analyzeReports([
    receita("a", "c1", "A", 1200, [
      { name: "Vitrificador", quantity: 1, subtotal: 1000 },
      { name: "Lavagem", quantity: 5, subtotal: 200 },
    ]),
  ]);

  assert.deepEqual(servicos.map((s) => s.name), ["Vitrificador", "Lavagem"]);
  assert.deepEqual(porQuantidade(servicos).map((s) => s.name), ["Lavagem", "Vitrificador"]);
  assert.deepEqual(servicos.map((s) => s.name), ["Vitrificador", "Lavagem"]);
});

test("sem receita nenhuma, devolve listas vazias e zero", () => {
  const r = analyzeReports([despesa("d", 100)]);
  assert.deepEqual(r.servicos, []);
  assert.deepEqual(r.clientes, []);
  assert.equal(r.receitaTotal, 0);
  assert.equal(r.receitaSemServico, 0);
});

test("porAtendimentos ordena por visitas, não por gasto", async () => {
  const { porAtendimentos } = await import("../src/lib/reports/analysis.ts");
  const { clientes } = analyzeReports([
    receita("a", "c1", "Gastador", 5000),
    receita("b", "c2", "Assíduo", 100),
    receita("c", "c2", "Assíduo", 100),
    receita("d", "c2", "Assíduo", 100),
  ]);

  assert.deepEqual(clientes.map((c) => c.name), ["Gastador", "Assíduo"]);
  assert.deepEqual(
    porAtendimentos(clientes).map((c) => c.name),
    ["Assíduo", "Gastador"]
  );
  // não mexe na lista recebida
  assert.deepEqual(clientes.map((c) => c.name), ["Gastador", "Assíduo"]);
});

test("o desconto da OS sai dos serviços, que somam o que entrou", () => {
  const r = analyzeReports([
    receita("a", "c1", "Valdemir", 600, [
      { name: "Polimento", quantity: 1, subtotal: 600 },
      { name: "Lavagem", quantity: 1, subtotal: 200 },
    ]),
  ]);

  assert.deepEqual(
    r.servicos.map((s) => [s.name, s.receita]),
    [["Polimento", 450], ["Lavagem", 150]]
  );
  assert.equal(r.receitaSemServico, 0);
});

test("serviço de cortesia conta como feito, sem render nada", () => {
  const r = analyzeReports([
    receita("a", "c1", "Giliar", 0, [{ name: "Lavagem", quantity: 1, subtotal: 250 }]),
  ]);

  assert.equal(r.servicos[0].quantidade, 1);
  assert.equal(r.servicos[0].receita, 0);
});

test("serviço sem preço não some com o dinheiro da OS", () => {
  const r = analyzeReports([
    receita("a", "c1", "Luan", 120, [{ name: "Lavagem", quantity: 1, subtotal: 0 }]),
  ]);

  assert.equal(r.servicos[0].quantidade, 1);
  assert.equal(r.receitaSemServico, 120);
});
