import {
  comValorMinimo,
  valorMinimoDe,
  type Condicoes,
} from "@/lib/whatsapp/conditions";

/**
 * As mensagens automáticas da oficina, sem a tela.
 *
 * O que continua fechado é o gatilho: quem dispara é o banco, então a oficina
 * escolhe entre os gatilhos que existem, não inventa um.
 */
export type WhatsappEvent =
  | "agendamento_criado"
  | "agendamento_reagendado"
  | "agendamento_cancelado"
  | "lembrete_vespera"
  | "pos_servico"
  | "manutencao";

export interface Flow {
  id: string;
  event: WhatsappEvent;
  name: string;
  body: string;
  active: boolean;
  offset_minutes: number;
  conditions: Condicoes | null;
}

export interface Gatilho {
  event: WhatsappEvent;
  titulo: string;
  quando: string;
  prazo: "nenhum" | "antes" | "depois";
  padraoMinutos: number;
  finalidade: string;
  padrao: string;
}

export const GATILHOS: Gatilho[] = [
  {
    event: "agendamento_criado",
    titulo: "Agendamento criado",
    quando: "Sai assim que a ordem é agendada.",
    prazo: "nenhum",
    padraoMinutos: 0,
    finalidade: "Confirmar o agendamento",
    padrao:
      "oi {{cliente}}, tudo certo! agendamos o {{veiculo}} para {{data}} às {{hora}} aqui na {{oficina}}. qualquer coisa é só chamar por aqui.",
  },
  {
    event: "agendamento_reagendado",
    titulo: "Agendamento remarcado",
    quando: "Sai quando a data ou a hora mudam.",
    prazo: "nenhum",
    padraoMinutos: 0,
    finalidade: "Avisar da remarcação",
    padrao:
      "oi {{cliente}}, remarcamos o {{veiculo}} para {{data}} às {{hora}}. se esse horário não ficar bom, me avisa que a gente ajusta.",
  },
  {
    event: "agendamento_cancelado",
    titulo: "Agendamento cancelado",
    quando: "Sai quando a ordem é cancelada.",
    prazo: "nenhum",
    padraoMinutos: 0,
    finalidade: "Avisar do cancelamento",
    padrao:
      "oi {{cliente}}, cancelamos o agendamento do {{veiculo}} que estava marcado para {{data}}. quando quiser remarcar, é só falar.",
  },
  {
    event: "lembrete_vespera",
    titulo: "Lembrete antes do horário",
    quando: "Sai antes do horário agendado.",
    prazo: "antes",
    padraoMinutos: 1440,
    finalidade: "Lembrar do horário",
    padrao:
      "oi {{cliente}}, passando pra lembrar do {{veiculo}} amanhã às {{hora}}. se precisar remarcar, me avisa que a gente resolve.",
  },
  {
    event: "pos_servico",
    titulo: "Depois do serviço",
    quando: "Sai depois que a ordem é finalizada.",
    prazo: "depois",
    padraoMinutos: 1440,
    finalidade: "Saber se ficou tudo certo",
    padrao:
      "oi {{cliente}}, tudo certo com o {{veiculo}}? qualquer coisa que tenha ficado fora do esperado, me chama que a gente resolve.",
  },
  {
    event: "manutencao",
    titulo: "Lembrete de manutenção",
    quando: "Sai bastante tempo depois da última finalização.",
    prazo: "depois",
    padraoMinutos: 129600,
    finalidade: "Chamar o cliente de volta",
    padrao:
      "oi {{cliente}}, já faz um tempo desde a última passada do {{veiculo}} aqui na {{oficina}}. quer deixar ele novo de novo? é só dizer o dia.",
  },
];

/** O que dá para encaixar no texto, com o nome que aparece no botão. */
export const VARIAVEIS = [
  { chave: "cliente", rotulo: "Nome do cliente", exemplo: "João" },
  { chave: "veiculo", rotulo: "Veículo", exemplo: "Honda Civic" },
  { chave: "placa", rotulo: "Placa", exemplo: "ABC1D23" },
  { chave: "servico", rotulo: "Serviço", exemplo: "Polimento" },
  { chave: "data", rotulo: "Data", exemplo: "14/03" },
  { chave: "hora", rotulo: "Hora", exemplo: "09:00" },
  { chave: "oficina", rotulo: "Nome da oficina", exemplo: "Oficina" },
] as const;

export function gatilhoDe(event: WhatsappEvent): Gatilho {
  return GATILHOS.find((g) => g.event === event) ?? GATILHOS[0];
}

/**
 * O nome que a tela antiga gravava em tudo.
 *
 * Como rótulo não diz nada (uma lista de quatro "padrão"), mostramos no lugar a
 * finalidade do gatilho, que vira o nome de verdade no primeiro salvamento.
 */
const NOME_HERDADO = "padrão";

export function finalidadeVisivel(flow: Pick<Flow, "name" | "event">) {
  return flow.name.trim().toLowerCase() === NOME_HERDADO
    ? gatilhoDe(flow.event).finalidade
    : flow.name;
}

/** O texto como o cliente lê, com dados de exemplo. */
export function comExemplos(body: string): string {
  return body
    .replace(
      /\{\{([a-z_]+)\}\}/g,
      (_, chave: string) => VARIAVEIS.find((v) => v.chave === chave)?.exemplo ?? ""
    )
    .trim();
}

/** O prazo é guardado em minutos, mas ninguém configura em minutos. */
export const UNIDADES = [
  { chave: "minutos", fator: 1 },
  { chave: "horas", fator: 60 },
  { chave: "dias", fator: 1440 },
] as const;

export type Unidade = (typeof UNIDADES)[number]["chave"];

/** Um ano: o teto que o banco aceita. */
const MAXIMO_DE_MINUTOS = 525600;

/** A maior unidade que divide certo: 1440 é "1 dia", 90 continua "90 minutos". */
export function decompor(minutos: number): { valor: number; unidade: Unidade } {
  if (minutos > 0 && minutos % 1440 === 0) {
    return { valor: minutos / 1440, unidade: "dias" };
  }
  if (minutos > 0 && minutos % 60 === 0) {
    return { valor: minutos / 60, unidade: "horas" };
  }
  return { valor: minutos, unidade: "minutos" };
}

function emLinguagemHumana(minutos: number): string {
  if (minutos === 0) return "na hora";
  const { valor, unidade } = decompor(minutos);
  return `${valor} ${valor === 1 ? unidade.slice(0, -1) : unidade}`;
}

const dinheiro = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

/** Como a lista resume quando a mensagem sai, e para quem. */
export function resumoDoEnvio(flow: Flow) {
  const g = gatilhoDe(flow.event);
  const partes = [g.titulo];
  if (g.prazo !== "nenhum") {
    partes.push(
      flow.offset_minutes === 0
        ? "na hora"
        : `${emLinguagemHumana(flow.offset_minutes)} ${g.prazo}`
    );
  }
  const minimo = valorMinimoDe(flow.conditions);
  // O corte precisa aparecer na lista: é a diferença entre "não está indo"
  // e "não está indo nestes casos".
  if (minimo) partes.push(`só acima de ${dinheiro.format(minimo)}`);
  return partes.join(" · ");
}

/**
 * A mensagem enquanto está sendo editada.
 *
 * O prazo e o valor ficam como foram digitados. Antes a tela convertia para
 * minutos e de volta a cada tecla: quem escrevia "24" com "horas" escolhido via
 * o campo virar "1 dias" no meio da digitação.
 */
export interface Rascunho {
  id: string | null;
  event: WhatsappEvent;
  name: string;
  body: string;
  active: boolean;
  quantidade: string;
  unidade: Unidade;
  minimo: string;
  conditions: Condicoes;
}

function prazoDe(minutos: number) {
  const { valor, unidade } = decompor(minutos);
  return { quantidade: String(valor), unidade };
}

export function novoRascunho(event: WhatsappEvent = "agendamento_criado"): Rascunho {
  const g = gatilhoDe(event);
  return {
    id: null,
    event,
    name: g.finalidade,
    body: g.padrao,
    active: false,
    ...prazoDe(g.padraoMinutos),
    minimo: "",
    conditions: {},
  };
}

export function rascunhoDe(flow: Flow): Rascunho {
  const minimo = valorMinimoDe(flow.conditions);
  return {
    id: flow.id,
    event: flow.event,
    name: finalidadeVisivel(flow),
    body: flow.body,
    active: flow.active,
    ...prazoDe(flow.offset_minutes),
    minimo: minimo ? String(minimo).replace(".", ",") : "",
    conditions: flow.conditions ?? {},
  };
}

/**
 * Trocar o gatilho muda o que o prazo significa, então ele volta ao padrão do
 * novo. O nome e o texto só acompanham se ninguém mexeu neles: senão uma
 * mensagem de manutenção sairia com o texto de "agendamos o seu carro".
 */
export function trocarGatilho(rascunho: Rascunho, event: WhatsappEvent): Rascunho {
  const antes = gatilhoDe(rascunho.event);
  const depois = gatilhoDe(event);
  return {
    ...rascunho,
    event,
    ...prazoDe(depois.padraoMinutos),
    name: rascunho.name === antes.finalidade ? depois.finalidade : rascunho.name,
    body: rascunho.body === antes.padrao ? depois.padrao : rascunho.body,
  };
}

/** Lê "1.200,50", "1200,5" e "1.200" (mil e duzentos). Vazio ou torto é null. */
function lerValor(texto: string): number | null {
  const limpo = texto.replace(/[R$\s]/g, "");
  if (!/^\d+(\.\d{3})*(,\d{1,2})?$/.test(limpo)) return null;
  return Number(limpo.replace(/\./g, "").replace(",", "."));
}

export type DadosDaMensagem = Omit<Flow, "id" | "conditions"> & {
  conditions: Condicoes;
};

/** O que vai para o banco, ou o que falta corrigir. */
export function conferir(
  rascunho: Rascunho
): { dados: DadosDaMensagem } | { erro: string } {
  if (!rascunho.name.trim()) return { erro: "Diga para que serve esta mensagem." };
  if (!rascunho.body.trim()) return { erro: "Escreva a mensagem antes de salvar." };

  let minutos = 0;
  if (gatilhoDe(rascunho.event).prazo !== "nenhum") {
    const quantidade = rascunho.quantidade.trim();
    if (!/^\d+$/.test(quantidade)) return { erro: "Informe quanto tempo, em número inteiro." };
    const fator = UNIDADES.find((u) => u.chave === rascunho.unidade)?.fator ?? 1;
    minutos = Number(quantidade) * fator;
    if (minutos > MAXIMO_DE_MINUTOS) return { erro: "O prazo máximo é de 365 dias." };
  }

  let minimo: number | null = null;
  if (rascunho.minimo.trim()) {
    minimo = lerValor(rascunho.minimo);
    if (minimo === null) return { erro: "Confira o valor mínimo. Exemplo: 200 ou 199,90." };
  }

  return {
    dados: {
      event: rascunho.event,
      name: rascunho.name.trim(),
      body: rascunho.body.trim(),
      active: rascunho.active,
      offset_minutes: minutos,
      conditions: comValorMinimo(rascunho.conditions, minimo),
    },
  };
}
