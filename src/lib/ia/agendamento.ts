import {
  createAnthropicClient,
  MAX_TOKENS_POR_VOLTA,
  agentModel,
  type Anthropic,
} from "@/lib/ia/anthropic";
import { interpretarResposta, montarInstrucoes, type DitadoBruto } from "@/lib/agenda/ditado";

/**
 * A frase vira campos de agendamento.
 *
 * Mesmo desenho da leitura de nota: ferramenta com schema em vez de pedir
 * JSON no texto, porque assim o formato vem garantido pela API e não por
 * sorte. E `effort: "low"` porque isto é extração, não raciocínio — cada
 * token é dinheiro e a frase tem dez palavras.
 */
export const FERRAMENTA_AGENDAMENTO: Anthropic.Beta.BetaTool = {
  name: "registrar_agendamento",
  description: "Devolve os campos lidos da frase para preencher o agendamento.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      cliente: { type: ["string", "null"], description: "Nome da pessoa, como foi dito." },
      veiculo: { type: ["string", "null"], description: "Marca, modelo e cor do carro." },
      placa: { type: ["string", "null"], description: "Placa, só letras e números." },
      data: { type: ["string", "null"], description: "Dia da chegada, AAAA-MM-DD." },
      hora: { type: ["string", "null"], description: "Hora da chegada, HH:MM em 24 horas." },
      data_fim: {
        type: ["string", "null"],
        description: "Dia da saída, AAAA-MM-DD, só se for outro dia.",
      },
      hora_fim: { type: ["string", "null"], description: "Hora da saída, HH:MM em 24 horas." },
      valor: { type: ["number", "null"], description: "Preço total combinado, em reais." },
      servicos: {
        type: "array",
        items: { type: "string" },
        description: "Nome de cada serviço citado, como foi dito. Vazio se nenhum.",
      },
      observacao: {
        type: ["string", "null"],
        description: "Recado que não cabe em nenhum outro campo.",
      },
      alteracao: {
        type: "boolean",
        description: "A frase pede para mexer em um agendamento que já existe.",
      },
    },
    required: [
      "cliente",
      "veiculo",
      "placa",
      "data",
      "hora",
      "data_fim",
      "hora_fim",
      "valor",
      "servicos",
      "observacao",
      "alteracao",
    ],
    additionalProperties: false,
  },
};

/** O dia da semana por extenso, para o modelo resolver "segunda que vem". */
function diaDaSemana(dataISO: string) {
  const dias = [
    "domingo",
    "segunda-feira",
    "terça-feira",
    "quarta-feira",
    "quinta-feira",
    "sexta-feira",
    "sábado",
  ];
  // Meio-dia UTC evita que o fuso jogue a data para o dia anterior.
  const d = new Date(`${dataISO}T12:00:00Z`);
  return dias[d.getUTCDay()] ?? "";
}

export async function lerAgendamento(input: {
  frase: string;
  hoje: string;
}): Promise<{ ditado: DitadoBruto } | { erro: string }> {
  const client = createAnthropicClient();

  const resposta = await client.beta.messages.create({
    model: agentModel(),
    max_tokens: MAX_TOKENS_POR_VOLTA,
    system: montarInstrucoes(input.hoje, diaDaSemana(input.hoje)),
    tools: [FERRAMENTA_AGENDAMENTO],
    messages: [
      {
        role: "user",
        content: `Leia esta frase e chame registrar_agendamento:\n\n${input.frase}`,
      },
    ],
    output_config: { effort: "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });

  if (resposta.stop_reason === "refusal") {
    return { erro: "Não consegui ler essa frase. Agende pelo formulário." };
  }

  const chamada = resposta.content.find(
    (bloco): bloco is Anthropic.Beta.BetaToolUseBlock =>
      bloco.type === "tool_use" && bloco.name === "registrar_agendamento"
  );

  if (!chamada) {
    return { erro: "Não entendi essa frase como um agendamento." };
  }

  return { ditado: interpretarResposta(chamada.input) };
}
