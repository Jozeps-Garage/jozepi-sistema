import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { vehicleEditableName, vehicleName } from "../src/lib/vehicles/format.ts";

/**
 * Esta regra vive em dois lugares: aqui e no CASE da migration 055. Se os dois
 * discordarem, o caminho do app roda primeiro (no primeiro salvamento) e grava
 * o nome errado de vez — a migration já não alcança a linha depois disso.
 * Os casos abaixo são os mesmos que o SQL trata.
 */
describe("nome editável do veículo", () => {
  it("junta marca e modelo dos carros antigos", () => {
    assert.equal(
      vehicleEditableName({ brand: "Volkswagen", model: "Gol" }),
      "Volkswagen Gol"
    );
  });

  it("não repete a marca quando o modelo já começa por ela", () => {
    assert.equal(
      vehicleEditableName({ brand: "jetour", model: "Jetour T1" }),
      "Jetour T1"
    );
  });

  it("não duplica quando marca e modelo são a mesma palavra", () => {
    assert.equal(
      vehicleEditableName({ brand: "aleatorio", model: "aleatorio" }),
      "aleatorio"
    );
  });

  it("devolve só o modelo nos carros novos, sem marca", () => {
    assert.equal(vehicleEditableName({ brand: "", model: "Logan" }), "Logan");
  });

  it("não confunde marca com um modelo que apenas começa parecido", () => {
    // "Fiat" não é prefixo de "Fiatinho" seguido de espaço: junta normalmente.
    assert.equal(
      vehicleEditableName({ brand: "Fiat", model: "Fiatinho" }),
      "Fiat Fiatinho"
    );
  });

  it("aguenta campo nulo vindo do banco", () => {
    assert.equal(vehicleEditableName({ brand: null, model: "Polo" }), "Polo");
    assert.equal(vehicleEditableName({ brand: "Fiat", model: null }), "Fiat");
    assert.equal(vehicleEditableName({ brand: null, model: null }), "");
  });

  it("o que a lista mostra não mudou", () => {
    assert.equal(vehicleName({ brand: "Fiat", model: "Argo" }), "Fiat Argo");
    assert.equal(vehicleName({ brand: "", model: "" }), "Veículo");
  });
});
