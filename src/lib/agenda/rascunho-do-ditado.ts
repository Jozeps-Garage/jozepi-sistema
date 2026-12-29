import { casarCarro, som } from "@/lib/agenda/casar-carro";
import { BUSINESS_END_TIME, BUSINESS_START_TIME, timeSlots } from "@/lib/agenda/constants";
import {
  casarServicos,
  horaDeFim,
  normalizar,
  type DitadoBruto,
} from "@/lib/agenda/ditado";
import type { AgendaService } from "@/lib/agenda/types";
import { formatMoneyInput } from "@/lib/utils/money";
import { vehicleName } from "@/lib/vehicles/format";
import type { Client } from "@/types/client";

/** O que a frase preenche no formulário de agendamento. */
export interface RascunhoDitado {
  clientId: string;
  vehicleId: string;
  serviceIds: string[];
  date: string;
  endDate: string;
  startTime: string;
  endTime: string;
  /** Vazio usa a soma dos serviços, como no formulário. */
  totalAmount: string;
  notes: string;
  /** O que foi dito, para ele conferir contra o que entrou nos campos. */
  frase: string;
  avisos: AvisoDoDitado[];
}

/** Preso a um campo: some quando ele mexe naquele campo. */
export interface AvisoDoDitado {
  campo: "clientId" | "vehicleId" | "serviceIds" | "startTime" | "endTime";
  texto: string;
}

const palavrasDoNome = (nome: string) =>
  normalizar(nome)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(som);

const carrosDe = (cliente: Client) =>
  (cliente.vehicles ?? []).map((v) => ({
    id: v.id,
    nome: vehicleName(v),
    placa: v.plate ?? null,
  }));

/**
 * Quem pode ser a pessoa que ele disse, do jeito mais exato que achar alguém.
 *
 * Devolve todos os empatados: pegar o primeiro Luciano da lista agendava o
 * cliente errado, e com ele o carro errado, sem ninguém perceber.
 */
function clientesPossiveis(dito: string, clientes: readonly Client[]) {
  const alvo = normalizar(dito);
  const ditas = palavrasDoNome(dito);
  if (ditas.length === 0) return [];

  const niveis = [
    (nome: string) => normalizar(nome) === alvo,
    // Por som: "Pasinato" acha "Pasinatto", mas "Luciana" não vira "Luciano".
    (nome: string) => {
      const doNome = palavrasDoNome(nome);
      return ditas.every((palavra) => doNome.includes(palavra));
    },
    (nome: string) => {
      const doNome = palavrasDoNome(nome);
      return ditas.every((palavra) => doNome.some((p) => p.startsWith(palavra)));
    },
  ];
  for (const serve of niveis) {
    const achados = clientes.filter((cliente) => serve(cliente.name));
    if (achados.length > 0) return achados;
  }
  return [];
}

function acharCliente(ditado: DitadoBruto, clientes: readonly Client[]) {
  const comEsteCarro = (cliente: Client) =>
    casarCarro(ditado, carrosDe(cliente)).achado !== null;

  if (!ditado.cliente) {
    // Só a placa já diz de quem é o carro.
    if (!ditado.placa) return { cliente: null, empatados: [] };
    const donos = clientes.filter((cliente) =>
      casarCarro({ placa: ditado.placa, veiculo: null }, carrosDe(cliente)).achado
    );
    return { cliente: donos.length === 1 ? donos[0] : null, empatados: [] };
  }

  const possiveis = clientesPossiveis(ditado.cliente, clientes);
  if (possiveis.length <= 1) return { cliente: possiveis[0] ?? null, empatados: [] };

  // Dois Lucianos, e só um tem Corolla: é esse.
  const peloCarro = possiveis.filter(comEsteCarro);
  return peloCarro.length === 1
    ? { cliente: peloCarro[0], empatados: [] }
    : { cliente: null, empatados: possiveis };
}

const lista = (nomes: readonly string[]) =>
  nomes.length < 2
    ? (nomes[0] ?? "")
    : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;

/** No celular, dez nomes no aviso empurrariam o formulário para fora da tela. */
const resumir = (nomes: readonly string[]) =>
  nomes.length <= 4
    ? lista(nomes)
    : `${nomes.slice(0, 3).join(", ")} e mais ${nomes.length - 3}`;

/**
 * Casa o que a frase disse com o cadastro e devolve o formulário preenchido.
 *
 * O que ficou em dúvida fica **em branco e com aviso**. Preencher com um
 * palpite parecia ajudar, mas o palpite errado passa despercebido: o campo
 * está cheio, então ninguém confere.
 */
export function montarRascunho({
  ditado,
  frase,
  clients,
  services,
  hoje,
}: {
  ditado: DitadoBruto;
  frase: string;
  clients: readonly Client[];
  services: readonly AgendaService[];
  hoje: string;
}): RascunhoDitado {
  const avisos: AvisoDoDitado[] = [];

  const { cliente, empatados } = acharCliente(ditado, clients);
  if (empatados.length > 0) {
    avisos.push({
      campo: "clientId",
      texto: `Tem ${empatados.length} clientes com “${ditado.cliente}”: ${resumir(
        empatados.map((c) => c.name)
      )}. Escolha qual é.`,
    });
  } else if (!cliente && ditado.cliente) {
    avisos.push({
      campo: "clientId",
      texto: `Não achei o cliente “${ditado.cliente}”. Escolha na lista ou cadastre.`,
    });
  }

  let vehicleId = "";
  if (cliente) {
    const carros = carrosDe(cliente);
    const dito = ditado.veiculo ?? ditado.placa;
    const carro = casarCarro(ditado, carros);
    vehicleId = carro.achado?.id ?? "";
    if (!dito) {
      // Sem dizer o carro, só dá para saber quando existe um.
      if (carros.length === 1) vehicleId = carros[0].id;
      else if (carros.length > 1) {
        avisos.push({
          campo: "vehicleId",
          texto: `${cliente.name} tem ${carros.length} carros. Escolha qual vem.`,
        });
      }
    } else if (carro.certeza === "parecido" && carro.achado) {
      avisos.push({
        campo: "vehicleId",
        texto: `Entendi “${dito}” e coloquei ${carro.achado.nome}. Confira o carro.`,
      });
    } else if (!carro.achado) {
      const tem = lista(carros.map((c) => c.nome));
      avisos.push({
        campo: "vehicleId",
        texto: carro.empate
          ? `Mais de um carro de ${cliente.name} serve para “${dito}”. Escolha qual vem.`
          : `Não achei “${dito}” nos carros de ${cliente.name}${
              tem ? ` (tem ${tem})` : ""
            }. Escolha ou cadastre.`,
      });
    }
  }

  const casados = casarServicos(
    ditado.servicos,
    services.filter((s) => s.active).map((s) => ({ id: s.id, nome: s.name }))
  );
  for (const servico of casados) {
    if (servico.achado) continue;
    const { empatados: opcoes, procurado } = servico;
    avisos.push({
      campo: "serviceIds",
      texto:
        opcoes.length > 0
          ? `Tem ${opcoes.length} serviços com “${procurado}”: ${resumir(
              opcoes.map((s) => s.nome)
            )}. Selecione qual é.`
          : `Não achei o serviço “${procurado}”. Selecione na lista.`,
    });
  }
  const serviceIds = casados
    .map((c) => c.achado?.id)
    .filter((id): id is string => Boolean(id));

  const date = ditado.data ?? hoje;
  const startTime = ditado.hora ?? "";
  const endDate = ditado.dataFim && ditado.dataFim > date ? ditado.dataFim : date;
  let endTime = ditado.horaFim ?? "";
  if (!endTime && endDate === date) {
    endTime = horaDeFim(
      startTime,
      serviceIds.map((id) => services.find((s) => s.id === id)?.duration_minutes),
      timeSlots
    );
  }
  if (endTime && startTime && endDate === date && endTime <= startTime) {
    avisos.push({
      campo: "endTime",
      texto: `A saída (${endTime}) ficou antes da chegada. Escolha a hora de sair.`,
    });
    endTime = "";
  }
  if (startTime && (startTime < BUSINESS_START_TIME || startTime >= BUSINESS_END_TIME)) {
    avisos.push({
      campo: "startTime",
      texto: `A chegada ficou às ${startTime}, fora do horário da loja. Confira.`,
    });
  }

  return {
    clientId: cliente?.id ?? "",
    vehicleId,
    serviceIds,
    date,
    endDate,
    startTime,
    endTime,
    totalAmount: ditado.valor === null ? "" : formatMoneyInput(ditado.valor),
    notes: ditado.observacao ?? "",
    frase,
    avisos,
  };
}
