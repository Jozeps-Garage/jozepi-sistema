import assert from "node:assert/strict";
import { test } from "node:test";
import {
  historicoDeBaixas,
  ordenarProdutos,
  preverBaixa,
  situacaoDoProduto,
  type Atendimento,
  type ProdutoDoEstoque,
} from "@/lib/products/historico";
import type { MovementKind, StockMovement } from "@/lib/products/stock";

const shampoo: ProdutoDoEstoque = {
  id: "p1",
  kind: "liquido",
  onHand: 1,
  preco: 100,
  acquiredOn: null,
  createdAt: "2026-06-20T15:00:00+00:00",
};
const pano: ProdutoDoEstoque = { ...shampoo, kind: "utensilio" };

let fila = 0;
function mov(
  kind: MovementKind,
  dia: string,
  quantity: number,
  balanceAfter: number,
  unitCost: number | null = null
): StockMovement {
  fila += 1;
  return {
    id: `m${fila}`,
    productId: "p1",
    kind,
    quantity,
    balanceAfter,
    occurredOn: dia,
    notes: null,
    transactionId: null,
    unitCost,
    createdAt: `2026-12-01T10:00:${String(fila).padStart(2, "0")}+00:00`,
  };
}

const carro = (dia: string, veiculoId: string, servicos = ["lavagem"]): Atendimento => ({
  id: `${dia}-${veiculoId}-${servicos}`,
  veiculoId,
  dia,
  servicos,
});

test("comprou e acabou: dias, carros e valor por carro", () => {
  const [baixa] = historicoDeBaixas(
    shampoo,
    [mov("entrada", "2026-10-11", 1, 1, 170), mov("baixa", "2026-12-01", 1, 0)],
    [
      carro("2026-10-10", "antes"),
      carro("2026-10-11", "a"),
      carro("2026-11-05", "b"),
      carro("2026-11-05", "b", ["motor"]), // mesmo carro, mesmo dia
      carro("2026-11-20", "a"), // voltou: conta de novo
      carro("2026-12-01", "c"),
      carro("2026-12-02", "depois"),
    ]
  );
  assert.equal(baixa.entrou, "2026-10-11");
  assert.equal(baixa.entrouAproximado, false);
  assert.equal(baixa.dias, 51);
  assert.equal(baixa.carros, 4);
  assert.equal(baixa.valor, 170);
  assert.equal(baixa.porCarro, 42.5);
});

test("ligado a um serviço, só conta os carros que o fizeram", () => {
  const [baixa] = historicoDeBaixas(
    shampoo,
    [mov("entrada", "2026-10-01", 1, 1, 600), mov("baixa", "2026-10-31", 1, 0)],
    [
      carro("2026-10-05", "a"),
      carro("2026-10-06", "b", ["coating"]),
      carro("2026-10-07", "c", ["lavagem", "coating"]),
    ],
    new Set(["coating"])
  );
  assert.equal(baixa.carros, 2);
  assert.equal(baixa.porCarro, 300);
});

test("líquido: a segunda embalagem conta de quando a primeira acabou", () => {
  const movimentos = [
    mov("entrada", "2026-09-01", 2, 2, 50),
    mov("baixa", "2026-09-20", 1, 1),
    mov("baixa", "2026-10-10", 1, 0),
  ];
  const carros = [
    carro("2026-09-10", "a"),
    carro("2026-09-20", "b"), // no dia da troca: é da primeira
    carro("2026-10-01", "c"),
  ];
  const [primeira, segunda] = historicoDeBaixas(shampoo, movimentos, carros);
  assert.deepEqual([primeira.dias, primeira.carros], [19, 2]);
  assert.equal(segunda.entrou, "2026-09-01");
  assert.equal(segunda.usadoDesde, "2026-09-20");
  assert.deepEqual([segunda.dias, segunda.carros], [20, 1]);

  // Panos são usados juntos: os dois contam desde a compra.
  const panos = historicoDeBaixas(pano, movimentos, carros);
  assert.deepEqual(panos.map((baixa) => baixa.dias), [19, 39]);
});

test("sai primeiro o mais antigo, pelo preço que ele custou", () => {
  const [baixa] = historicoDeBaixas(
    pano,
    [
      mov("entrada", "2026-09-01", 1, 1, 10),
      mov("entrada", "2026-10-01", 2, 3, 20),
      mov("baixa", "2026-11-01", 2, 1),
    ],
    []
  );
  assert.equal(baixa.entrou, "2026-09-01");
  assert.equal(baixa.valor, 30);
  assert.equal(baixa.porCarro, null);
});

test("baixa lançada depois, com data de antes da compra nova", () => {
  const [baixa] = historicoDeBaixas(
    shampoo,
    [
      mov("entrada", "2026-10-01", 1, 1, 80),
      mov("entrada", "2026-12-01", 1, 2, 90),
      mov("baixa", "2026-11-30", 1, 1),
    ],
    []
  );
  assert.equal(baixa.entrou, "2026-10-01");
  assert.equal(baixa.valor, 80);
  assert.equal(baixa.dias, 60);
});

test("sem compra registrada, vale o cadastro e a conta sai como aproximada", () => {
  const [baixa] = historicoDeBaixas(
    shampoo,
    [mov("baixa", "2026-10-22", 1, 0)],
    []
  );
  assert.equal(baixa.entrou, "2026-06-20");
  assert.equal(baixa.entrouAproximado, true);
  assert.equal(baixa.valor, 100);
  assert.equal(baixa.valorAproximado, true);
});

test("compra com data de depois da saída não vira duração", () => {
  const [baixa] = historicoDeBaixas(
    shampoo,
    [mov("entrada", "2026-10-23", 1, 1, 105), mov("baixa", "2026-10-09", 1, 0)],
    [carro("2026-10-09", "a")]
  );
  assert.equal(baixa.dias, null);
  assert.equal(baixa.carros, 0);
});

test("contagem que baixou o saldo descarta primeiro o que não tem compra", () => {
  const [baixa] = historicoDeBaixas(
    shampoo,
    [
      mov("entrada", "2026-10-15", 1, 3, 40), // já havia 2 sem compra
      mov("revisao", "2026-10-20", 1, 1),
      mov("baixa", "2026-11-15", 1, 0),
    ],
    []
  );
  assert.equal(baixa.entrou, "2026-10-15");
  assert.equal(baixa.valorAproximado, false);
});

test("situação: tem, acabou e o que nunca entrou", () => {
  assert.equal(situacaoDoProduto(shampoo, []).estado, "tem");
  assert.equal(situacaoDoProduto({ ...shampoo, onHand: 0 }, []).estado, "semEntrada");

  const acabou = situacaoDoProduto({ ...shampoo, onHand: 0 }, [
    mov("entrada", "2026-10-01", 1, 1),
    mov("baixa", "2026-11-01", 1, 0),
  ]);
  assert.equal(acabou.estado, "acabou");
  assert.equal(acabou.saiu, "2026-11-01");
});

test("patrimônio sem contagem existe até alguém dar baixa", () => {
  const politriz: ProdutoDoEstoque = { ...shampoo, kind: "patrimonio", onHand: 0 };
  const hoje = situacaoDoProduto(politriz, []);
  assert.deepEqual([hoje.estado, hoje.quantidade], ["tem", 1]);
  const vendida = situacaoDoProduto(politriz, [mov("baixa", "2026-12-10", 1, 0)]);
  assert.equal(vendida.estado, "acabou");
});

test("a prévia da baixa é a mesma conta do histórico", () => {
  const entrada = mov("entrada", "2026-10-11", 1, 1, 170);
  const carros = [carro("2026-10-20", "a"), carro("2026-10-21", "b")];
  const previa = preverBaixa(shampoo, [entrada], carros, undefined, {
    quantidade: 1,
    dia: "2026-10-31",
  });
  const [gravada] = historicoDeBaixas(
    shampoo,
    [entrada, mov("baixa", "2026-10-31", 1, 0)],
    carros
  );
  assert.equal(previa.porCarro, 85);
  assert.deepEqual({ ...previa, movimento: null }, { ...gravada, movimento: null });
});

test("ordem da lista", () => {
  const lista = [
    { name: "Cera", preco: 50, entrou: "2026-10-01" },
    { name: "água", preco: 200, entrou: null },
    { name: "Balde", preco: 50, entrou: "2026-12-01" },
  ];
  const nomes = (ordem: Parameters<typeof ordenarProdutos>[1]) =>
    ordenarProdutos(lista, ordem).map((produto) => produto.name);
  assert.deepEqual(nomes("nome"), ["água", "Balde", "Cera"]);
  assert.deepEqual(nomes("entrada"), ["Balde", "Cera", "água"]);
  assert.deepEqual(nomes("preco"), ["água", "Balde", "Cera"]);
});
