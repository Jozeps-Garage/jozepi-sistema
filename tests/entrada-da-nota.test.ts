import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { porNotaNoEstoque, type LinhaComprada } from "@/lib/products/entrada-da-nota";

type Linha = Record<string, unknown>;
type Falha = (tabela: string, acao: string, dados: Linha) => string | null;

/** Um banco de mentira com o pouco que a entrada usa: grava, lê e falha a pedido. */
function banco(produtos: Linha[], falha: Falha = () => null) {
  const tabelas: Record<string, Linha[]> = {
    products: produtos.map((produto) => ({ ...produto })),
    stock_movements: [],
  };
  let proximo = 1;

  function from(tabela: string) {
    const filtros: [string, unknown][] = [];
    let acao = "select";
    let dados: Linha = {};
    let um = false;

    const executar = () => {
      const linhas = tabelas[tabela];
      const erro = falha(tabela, acao, dados);
      if (erro) return { data: null, error: { message: erro } };
      const passa = (linha: Linha) =>
        filtros.every(([coluna, valor]) => linha[coluna] === valor);
      if (acao === "insert" || acao === "upsert") {
        const nova = { id: `mov-${proximo++}`, ...dados };
        linhas.push(nova);
        return { data: um ? nova : [nova], error: null };
      }
      const achadas = linhas.filter(passa);
      if (acao === "update") achadas.forEach((linha) => Object.assign(linha, dados));
      if (acao === "delete") {
        tabelas[tabela] = linhas.filter((linha) => !passa(linha));
      }
      return { data: um ? (achadas[0] ?? null) : achadas, error: null };
    };

    const consulta: Record<string, unknown> = {
      select: () => consulta,
      order: () => consulta,
      eq: (coluna: string, valor: unknown) => {
        filtros.push([coluna, valor]);
        return consulta;
      },
      single: () => {
        um = true;
        return consulta;
      },
      then: (ok: (valor: unknown) => unknown) => Promise.resolve(executar()).then(ok),
    };
    for (const nome of ["insert", "upsert", "update", "delete"]) {
      consulta[nome] = (valor: Linha = {}) => {
        acao = nome;
        dados = valor;
        return consulta;
      };
    }
    return consulta;
  }

  return { tabelas, cliente: { from } as unknown as SupabaseClient };
}

const OFICINA = "oficina";
const cera = {
  id: "cera",
  workshop_id: OFICINA,
  name: "Cera",
  kind: "liquido",
  on_hand: 2,
  total_cost: "50,00",
};

function linha(patch: Partial<LinhaComprada>): LinhaComprada {
  return {
    description: "",
    productId: "",
    quantity: "1",
    unitAmount: "",
    volumeMl: "",
    ...patch,
  };
}

const lancar = (cliente: SupabaseClient, linhas: LinhaComprada[]) =>
  porNotaNoEstoque(cliente, OFICINA, {
    transactionId: "despesa",
    linhas,
    dia: "2026-12-14",
    supplierId: null,
  });

test("produto novo é cadastrado e já entra com quantidade, preço e dia", async () => {
  const { tabelas, cliente } = banco([]);
  const { linhas, mudou, falha } = await lancar(cliente, [
    linha({ description: "Cutmax", novoTipo: "liquido", quantity: "2", unitAmount: "130,00" }),
  ]);

  const [produto] = tabelas.products;
  const [entrada] = tabelas.stock_movements;
  assert.equal(falha, null);
  assert.equal(mudou, true);
  assert.equal(produto.on_hand, 2);
  assert.equal(entrada.product_id, produto.id);
  assert.equal(entrada.occurred_on, "2026-12-14");
  assert.equal(entrada.unit_cost, 130);
  assert.equal(linhas[0].productId, produto.id);
  assert.equal(linhas[0].stockApplied, true);
});

test("se a entrada falha, o produto novo fica ligado e salvar de novo completa", async () => {
  let fora = true;
  const { tabelas, cliente } = banco([], (tabela, acao) =>
    fora && tabela === "stock_movements" && acao === "insert" ? "sem conexão" : null
  );
  const primeira = await lancar(cliente, [
    linha({ description: "Cutmax", novoTipo: "liquido", unitAmount: "130,00" }),
  ]);
  assert.match(primeira.falha ?? "", /Cutmax \(sem conexão\)/);
  assert.equal(primeira.mudou, true);
  assert.equal(primeira.linhas[0].productId, tabelas.products[0].id);
  assert.equal(primeira.linhas[0].stockApplied, undefined);

  fora = false;
  const segunda = await lancar(cliente, primeira.linhas);
  assert.equal(segunda.falha, null);
  assert.equal(tabelas.products.length, 1);
  assert.equal(tabelas.products[0].on_hand, 1);
  assert.equal(tabelas.stock_movements.length, 1);
});

test("uma linha que falha não segura as outras", async () => {
  const { tabelas, cliente } = banco([cera], (tabela, acao, dados) =>
    tabela === "products" && acao === "upsert" && dados.name === "Cutmax" ? "recusado" : null
  );
  const { linhas, falha } = await lancar(cliente, [
    linha({ description: "Cutmax", novoTipo: "liquido" }),
    linha({ description: "Cera", productId: "cera", quantity: "3" }),
  ]);
  assert.match(falha ?? "", /Não entrou no estoque: Cutmax/);
  assert.equal(linhas[1].stockApplied, true);
  assert.equal(tabelas.products[0].on_hand, 5);
});

test("sem conseguir mudar o saldo, a compra não fica registrada pela metade", async () => {
  const { tabelas, cliente } = banco([cera], (tabela, acao) =>
    tabela === "products" && acao === "update" ? "sem conexão" : null
  );
  const { linhas, falha } = await lancar(cliente, [
    linha({ description: "Cera", productId: "cera" }),
  ]);
  assert.match(falha ?? "", /Cera/);
  assert.equal(linhas[0].stockApplied, undefined);
  assert.equal(tabelas.stock_movements.length, 0);
});

test("quantidade zerada e produto apagado são avisados, e não pulados calados", async () => {
  const { tabelas, cliente } = banco([cera]);
  const { falha } = await lancar(cliente, [
    linha({ description: "Cera", productId: "cera", quantity: "0" }),
    linha({ description: "Pano", productId: "apagado" }),
  ]);
  assert.match(falha ?? "", /Não entraram.*Cera \(a quantidade está zerada\).*Pano \(o produto não existe mais\)/);
  assert.equal(tabelas.stock_movements.length, 0);
});

test("o que já entrou, serviço e linha solta não mexem no estoque", async () => {
  const { tabelas, cliente } = banco([cera]);
  const { mudou, falha } = await lancar(cliente, [
    linha({ description: "Cera", productId: "cera", stockApplied: true }),
    linha({ description: "Frete", stockApplied: true }),
    linha({ description: "Coisa avulsa" }),
  ]);
  assert.equal(mudou, false);
  assert.equal(falha, null);
  assert.equal(tabelas.products[0].on_hand, 2);
});

test("o mesmo produto em duas linhas soma, novo ou não", async () => {
  const { tabelas, cliente } = banco([cera]);
  await lancar(cliente, [
    linha({ description: "Cera", productId: "cera", quantity: "1" }),
    linha({ description: "Cera", productId: "cera", quantity: "4" }),
    linha({ description: "Boina", novoTipo: "utensilio" }),
    linha({ description: "BOINA", novoTipo: "utensilio" }),
  ]);
  assert.equal(tabelas.products.length, 2);
  assert.equal(tabelas.products[0].on_hand, 7);
  assert.equal(tabelas.products[1].on_hand, 2);
});
