import assert from "node:assert/strict";
import { test } from "node:test";
import { casarCarro } from "@/lib/agenda/casar-carro";
import { interpretarResposta } from "@/lib/agenda/ditado";
import { montarRascunho } from "@/lib/agenda/rascunho-do-ditado";
import type { AgendaService } from "@/lib/agenda/types";
import { parseAppointmentAmount } from "@/lib/agenda/utils";
import { formatMoneyInput } from "@/lib/utils/money";
import type { Client } from "@/types/client";

const carros = (...nomes: string[]) =>
  nomes.map((nome, i) => ({ id: `${i}`, nome, placa: null }));
const achar = (veiculo: string, ...nomes: string[]) => {
  const r = casarCarro({ veiculo, placa: null }, carros(...nomes));
  return r.achado ? `${r.achado.nome}:${r.certeza}` : r.empate ? "empate" : null;
};

test("marca igual não basta para ser o mesmo carro", () => {
  assert.equal(achar("nissan kicks", "Nissan kait"), null);
  assert.equal(achar("Volkswagen Polo", "Volkswagen Gol"), null);
});

test("acha o carro do jeito que o ditado escreve", () => {
  assert.equal(achar("t cross", "Onix", "Volkswagen T-Cross"), "Volkswagen T-Cross:certo");
  assert.equal(achar("HB 20", "Onix", "Hyundai HB20"), "Hyundai HB20:certo");
  assert.equal(achar("honix", "Chevrolet Montana", "Chevrolet Onix"), "Chevrolet Onix:certo");
  assert.equal(achar("cruse", "Chevrolet cruze", "HR-V"), "Chevrolet cruze:certo");
  assert.equal(achar("tracker preto", "Chevrolet Tracker"), "Chevrolet Tracker:certo");
  assert.equal(achar("Dodge RAM", "Dodge RAM"), "Dodge RAM:certo");
});

test("parecido entra, mas pede conferência", () => {
  assert.equal(achar("nivos", "Frontier", "Nivus"), "Nivus:parecido");
  assert.equal(achar("BMW 320", "BMW 320i"), "BMW 320i:parecido");
});

test("nomes curtos e números não são confundidos", () => {
  assert.equal(achar("gol", "Golf"), null);
  assert.equal(achar("polo", "Fiat Palio"), null);
  assert.equal(achar("Jetour T1", "Jetour T2"), null);
  assert.equal(achar("s10", "Frontier", "S10"), "S10:certo");
});

test("a cor desempata, e sem desempate ele escolhe", () => {
  assert.equal(achar("volvo azul", "SW4 Branca", "Volvo azul"), "Volvo azul:certo");
  assert.equal(achar("gol branco", "Gol preto", "Gol branco"), "Gol branco:certo");
  assert.equal(achar("marruá", "Agrale Marruá", "Agrale Marruá"), "empate");
});

test("a placa ganha do modelo", () => {
  const r = casarCarro({ veiculo: "Corolla", placa: "ABC1D23" }, [
    { id: "1", nome: "Honda Civic", placa: "abc-1d23" },
    { id: "2", nome: "Toyota Corolla", placa: "XYZ9876" },
  ]);
  assert.equal(r.achado?.id, "1");
});

const cliente = (id: string, name: string, ...nomes: string[]) =>
  ({
    id,
    name,
    vehicles: nomes.map((model, i) => ({ id: `${id}-${i}`, brand: "", model, plate: null })),
  }) as unknown as Client;

const CLIENTES = [
  cliente("a", "Américo Pasinatto", "Nissan kait"),
  cliente("l1", "Luciano Alfa", "Gol"),
  cliente("l2", "Luciano Beta", "Toyota Corolla"),
  cliente("f", "Fernando", "Frontier", "Nivus"),
];
const SERVICOS = [
  { id: "s1", name: "Lavagem Técnica", price: 250, duration_minutes: 240, active: true },
  { id: "s2", name: "Lavagem Simples", price: 100, duration_minutes: 60, active: true },
] as AgendaService[];

const rascunho = (dito: Record<string, unknown>) =>
  montarRascunho({
    ditado: interpretarResposta(dito),
    frase: "frase",
    clients: CLIENTES,
    services: SERVICOS,
    hoje: "2026-12-29",
  });
const campos = (r: ReturnType<typeof rascunho>) => r.avisos.map((a) => a.campo);

test("a saída e o valor ditos ganham da duração e do preço do serviço", () => {
  const r = rascunho({
    cliente: "américo pasinato",
    veiculo: "nissan kait",
    data: "2026-12-30",
    hora: "09:00",
    hora_fim: "11:00",
    valor: 150,
    servicos: ["lavagem técnica"],
  });
  assert.equal(r.clientId, "a");
  assert.equal(r.vehicleId, "a-0");
  assert.equal(r.endTime, "11:00");
  assert.equal(r.totalAmount, "150,00");
  assert.deepEqual(r.avisos, []);
});

test("sem saída dita, vale a duração; sem valor, a soma dos serviços", () => {
  const r = rascunho({ cliente: "américo", hora: "09:00", servicos: ["lavagem técnica"] });
  assert.equal(r.endTime, "13:00");
  assert.equal(r.totalAmount, "");
  assert.equal(r.vehicleId, "a-0");
});

test("chega num dia e sai no outro", () => {
  const r = rascunho({ data: "2026-12-30", hora: "13:00", data_fim: "2026-12-31", hora_fim: "08:00" });
  assert.equal(r.endDate, "2026-12-31");
  assert.equal(r.endTime, "08:00");
  assert.deepEqual(campos(r), []);
});

test("saída em outro dia sem hora não inventa a hora", () => {
  const r = rascunho({ data: "2026-12-30", hora: "09:00", data_fim: "2026-12-31", servicos: ["lavagem técnica"] });
  assert.equal(r.endDate, "2026-12-31");
  assert.equal(r.endTime, "");
});

test("saída antes da chegada fica em branco e avisa", () => {
  const r = rascunho({ hora: "14:00", hora_fim: "11:00" });
  assert.equal(r.endTime, "");
  assert.deepEqual(campos(r), ["endTime"]);
});

test("carro que o cliente não tem fica em branco, não vira outro carro", () => {
  const r = rascunho({ cliente: "américo", veiculo: "nissan kicks" });
  assert.equal(r.vehicleId, "");
  assert.deepEqual(campos(r), ["vehicleId"]);
  assert.match(r.avisos[0].texto, /nissan kicks.*Nissan kait/);
});

test("dois clientes com o mesmo nome: o carro diz qual é", () => {
  assert.equal(rascunho({ cliente: "luciano", veiculo: "corolla" }).clientId, "l2");
});

test("dois clientes com o mesmo nome e nada para separar: ele escolhe", () => {
  const r = rascunho({ cliente: "luciano" });
  assert.equal(r.clientId, "");
  assert.match(r.avisos[0].texto, /Luciano Alfa e Luciano Beta/);
});

test("Luciana não vira Luciano", () => {
  assert.equal(rascunho({ cliente: "luciana alfa" }).clientId, "");
});

test("cliente com vários carros e nenhum dito: ele escolhe", () => {
  const r = rascunho({ cliente: "fernando" });
  assert.equal(r.vehicleId, "");
  assert.deepEqual(campos(r), ["vehicleId"]);
});

test("serviço que vale para dois fica para ele escolher", () => {
  const r = rascunho({ servicos: ["lavagem"] });
  assert.deepEqual(r.serviceIds, []);
  assert.deepEqual(campos(r), ["serviceIds"]);
  assert.match(r.avisos[0].texto, /Lavagem Técnica e Lavagem Simples/);
});

test("chegada fora do horário da loja pede conferência", () => {
  assert.deepEqual(campos(rascunho({ hora: "19:00" })), ["startTime"]);
  assert.deepEqual(campos(rascunho({ hora: "07:00" })), []);
});

test("valor com centavos volta igual do campo", () => {
  for (const valor of [150.5, 1250, 1234.56, 0.9]) {
    assert.equal(parseAppointmentAmount(formatMoneyInput(valor)), valor);
  }
});
