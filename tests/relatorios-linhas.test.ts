import { strict as assert } from "node:assert";
import { test } from "node:test";
import { getReportRange, isDateInRange, rotuloDoPeriodo } from "../src/lib/reports/date-range.ts";
import { buildListExportPayload, buildReceiptPayload } from "../src/lib/reports/export-data.ts";
import { montarPlanilha } from "../src/lib/reports/export-excel.ts";
import {
  ajusteDaOS,
  montarLinha,
  resumir,
  type AtendimentoDaOS,
  type LancamentoDoBanco,
} from "../src/lib/reports/linhas.ts";
import type { ReportTransactionRow, WorkshopInfo } from "../src/lib/reports/types.ts";

const OFICINA: WorkshopInfo = {
  name: "Oficina",
  document: null,
  phone: null,
  address: null,
  logoUrl: null,
  timezone: "America/Sao_Paulo",
};

function lancamento(mudancas: Partial<LancamentoDoBanco> = {}): LancamentoDoBanco {
  return {
    id: "t1",
    type: "receita",
    description: "Tobias - Lavagem",
    amount: "130.00",
    category: "Serviço",
    service_order_id: "os1",
    supplier_id: null,
    transaction_date: "2026-11-30",
    effective_date: "2026-12-01",
    due_date: "2026-11-30",
    payment_status: "pago",
    sequential_number: 12,
    ...mudancas,
  };
}

function atendimento(mudancas: Partial<AtendimentoDaOS> = {}): AtendimentoDaOS {
  return {
    clientId: "c1",
    clientName: "Tobias",
    paymentStatus: "pago",
    items: [{ name: "Lavagem", quantity: 1, unitPrice: 130, subtotal: 130 }],
    ...mudancas,
  };
}

function linha(
  mudancas: Partial<LancamentoDoBanco> = {},
  os: AtendimentoDaOS | undefined = atendimento(),
  fornecedor = ""
): ReportTransactionRow {
  const row = montarLinha(lancamento(mudancas), os, fornecedor);
  assert.ok(row);
  return row;
}

const despesa = (mudancas: Partial<LancamentoDoBanco> = {}) =>
  linha(
    {
      id: "d1",
      type: "despesa",
      description: "Internet",
      amount: 100,
      service_order_id: null,
      ...mudancas,
    },
    undefined
  );

test("o serviço de novembro pago em dezembro é dinheiro de dezembro", () => {
  const row = linha();
  assert.equal(row.date, "2026-12-01");
  assert.equal(row.feitoEm, "2026-11-30");
  assert.equal(row.pago, true);
  assert.equal(row.amount, 130);
});

test("sem data de pagamento, vale a do lançamento", () => {
  assert.equal(linha({ effective_date: null }).date, "2026-11-30");
});

test("a parcela que ainda não venceu fica no dia em que vence, e não paga", () => {
  const row = despesa({
    payment_status: "pendente",
    transaction_date: "2026-11-08",
    effective_date: null,
    due_date: "2027-01-08",
  });
  assert.equal(row.pago, false);
  assert.equal(row.date, "2027-01-08");
});

test("na receita de OS, quem diz se foi pago é a OS", () => {
  assert.equal(linha({}, atendimento({ paymentStatus: "pendente" })).pago, false);
  assert.equal(linha({}, atendimento({ paymentStatus: "parcial" })).pago, false);
  assert.equal(linha({ payment_status: "pendente" }).pago, true);
});

test("OS que não está mais finalizada não conta como dinheiro recebido", () => {
  const row = montarLinha(lancamento(), undefined, "");
  assert.equal(row?.pago, false);
  assert.equal(row?.clientName, "Avulso");
});

test("cancelado não vira linha", () => {
  assert.equal(
    montarLinha(lancamento(), atendimento({ paymentStatus: "cancelado" }), ""),
    null
  );
});

test("o resumo separa o que entrou do que saiu", () => {
  const r = resumir([linha(), linha({ amount: 70 }), despesa({ amount: 250 })]);
  assert.deepEqual(r, {
    receitas: 200,
    despesas: 250,
    lucro: -50,
    atendimentos: 2,
    media: 100,
  });
  assert.equal(resumir([despesa()]).media, null);
});

test("ajusteDaOS diz o desconto e o acréscimo, sem sobra de centavo", () => {
  const items = [
    { name: "A", quantity: 1, unitPrice: 0.1, subtotal: 0.1 },
    { name: "B", quantity: 1, unitPrice: 0.2, subtotal: 0.2 },
  ];
  assert.equal(ajusteDaOS({ amount: 0.3, items }), 0);
  assert.equal(ajusteDaOS({ amount: 0.2, items }), -0.1);
  assert.equal(ajusteDaOS({ amount: 1.3, items }), 1);
  assert.equal(ajusteDaOS({ amount: 50, items: [] }), 0);
});

test("o comprovante fecha: serviços mais desconto dão o total", () => {
  const { groups, grandTotal, datas, referenteA } = buildReceiptPayload({
    rows: [linha({ amount: 100 }), despesa()],
    clients: [],
    workshop: OFICINA,
  });
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].rows[0].linhas, [
    { texto: "Lavagem", valor: 130 },
    { texto: "Desconto", valor: -30 },
  ]);
  assert.equal(grandTotal, 100);
  // O cliente quer o dia do serviço, não o dia em que o Pix caiu.
  assert.equal(datas, "30/11/2026");
  assert.equal(referenteA, "Tobias");
});

test("na planilha, valor e data são números, e a coluna soma o lucro", () => {
  const sheet = montarPlanilha(
    buildListExportPayload({
      rows: [linha(), despesa({ amount: 100, effective_date: "2026-12-10" })],
      workshop: OFICINA,
      periodLabel: "01/12/2026 a 31/12/2026",
      clientLabel: null,
    })
  );
  const celulas = Object.entries(sheet).filter(([id]) => /^[A-Z]+\d+$/.test(id));
  const cabecalho = celulas.find(([, c]) => c.v === "Pago em")![0];
  const primeira = Number(cabecalho.slice(1)) + 1;

  assert.equal(sheet[`A${primeira}`].t, "n");
  // 46366 é 10/12/2026 no Excel.
  assert.equal(sheet[`A${primeira}`].v, 46366);
  assert.equal(sheet[`H${primeira}`].v, -100);
  assert.equal(sheet[`H${primeira + 1}`].v, 130);
});

test("datas trocadas viram o intervalo entre elas", () => {
  const range = getReportRange("custom", "2026-12-20", "2026-12-01");
  assert.equal(rotuloDoPeriodo("custom", range), "01/12/2026 a 20/12/2026");
  assert.ok(isDateInRange("2026-12-20", range));
  assert.ok(isDateInRange("2026-12-01", range));
  assert.ok(!isDateInRange("2026-12-21", range));
});

test("um dia só aparece como um dia", () => {
  const hoje = new Date(2026, 11, 29, 15);
  assert.equal(rotuloDoPeriodo("today", getReportRange("today", "", "", hoje)), "29/12/2026");
  assert.equal(
    rotuloDoPeriodo("allTime", getReportRange("allTime", "", "", hoje)),
    "Desde o começo até 29/12/2026"
  );
});
