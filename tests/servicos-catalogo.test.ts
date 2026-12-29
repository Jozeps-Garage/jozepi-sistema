import assert from "node:assert/strict";
import { test } from "node:test";
import {
  agruparServicos,
  custoDoServico,
  formatDuration,
  opcoesDeDuracao,
} from "@/lib/services/catalogo";
import { formatMoneyInput, parseCurrencyInput } from "@/lib/utils/money";

const servico = (name: string, category: string | null, active = true) => ({
  name,
  category,
  active,
});

test("separa por tipo, em ordem de nome, com os desativados no fim", () => {
  const grupos = agruparServicos([
    servico("Polimento", "Outros"),
    servico("Vitrificador", "Coating"),
    servico("Água", null),
    servico("Cera antiga", "Coating", false),
    servico("Cera", "coating"),
  ]);
  assert.deepEqual(
    grupos.map((g) => [g.nome, g.itens.map((i) => i.name)]),
    [
      ["Coating", ["Cera", "Vitrificador"]],
      ["Serviços", ["Água", "Polimento"]],
      ["Desativados", ["Cera antiga"]],
    ]
  );
});

test("bloco sem nada não aparece", () => {
  assert.deepEqual(agruparServicos([]), []);
});

test("a duração que o serviço já tem sempre está na lista", () => {
  assert.equal(opcoesDeDuracao(60).length, 16);
  const com45 = opcoesDeDuracao(45).map((o) => o.value);
  assert.deepEqual(com45.slice(0, 3), ["30", "45", "60"]);
});

test("duração por extenso", () => {
  assert.equal(formatDuration(90), "1h30");
  assert.equal(formatDuration(30), "30 min");
  assert.equal(formatDuration(480), "8h");
  assert.equal(formatDuration(null), "");
});

test("preço com centavos volta igual do campo", () => {
  for (const valor of [82.5, 90, 1250, 1234.56]) {
    assert.equal(parseCurrencyInput(formatMoneyInput(valor)), valor);
  }
});

test("custo com centavos soma certo e fecha com a margem", () => {
  const avulso = (cost: string) => ({
    id: cost,
    productId: null,
    amount: "",
    label: "Item",
    cost,
  });
  // 12.5 do banco vira "12,50" no campo; como "12.5" era lido R$ 125.
  assert.equal(custoDoServico([avulso(formatMoneyInput(12.5))], []), 12.5);
  assert.equal(custoDoServico([avulso("0,10"), avulso("0,20")], []), 0.3);
});
