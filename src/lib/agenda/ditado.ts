import { BUSINESS_END_TIME, BUSINESS_START_TIME } from "@/lib/agenda/constants";

/**
 * Agendar escrevendo ou falando uma frase.
 *
 * "João Silva, Civic ABC1D23, amanhã às 14h, polimento" vira um agendamento
 * preenchido na tela — que o Jozemar confere e salva no botão de sempre.
 *
 * A divisão de trabalho aqui é de propósito:
 *
 *   * o modelo só **extrai** o que a frase diz, em texto solto, e resolve o
 *     "amanhã" contra a data de hoje;
 *   * o **código** é quem casa esses textos com o cliente, o veículo e os
 *     serviços que existem no cadastro.
 *
 * Fosse o modelo escolhendo id, seria preciso mandar o cadastro inteiro no
 * prompt a cada frase (caro, e pior quanto mais a oficina cresce), e um id
 * inventado viraria agendamento no cliente errado. Casando aqui, o erro
 * possível é "não achei", que a tela mostra, em vez de "achei errado".
 */

export interface DitadoBruto {
  cliente: string | null;
  veiculo: string | null;
  placa: string | null;
  /** AAAA-MM-DD, já resolvido contra hoje. */
  data: string | null;
  /** HH:MM em 24h, quando o carro chega. */
  hora: string | null;
  /** AAAA-MM-DD, só quando o carro sai em outro dia. */
  dataFim: string | null;
  /** HH:MM em 24h, quando o carro sai. */
  horaFim: string | null;
  /** Total combinado, em reais. */
  valor: number | null;
  servicos: string[];
  observacao: string | null;
  /** A frase pede para mexer em um agendamento que já existe. */
  alteracao: boolean;
}

export interface ItemDeCadastro {
  id: string;
  nome: string;
}

export interface Casamento<T> {
  achado: T | null;
  /** O que a frase dizia, para a tela mostrar quando não achou. */
  procurado: string;
  /** exato | parcial — parcial pede conferência mais atenta. */
  como: "exato" | "parcial" | "nenhum";
  /** Todos os que serviriam, quando é mais de um: "lavagem" vale para várias. */
  empatados: T[];
}

/** Sem acento, sem caixa, sem espaço sobrando: a base de qualquer comparação. */
export function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Texto que veio vazio, em branco ou como "null" não é resposta. */
function limpar(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const t = valor.trim();
  if (!t || t.toLowerCase() === "null") return null;
  return t;
}

/**
 * Valida o que o modelo devolveu.
 *
 * Campo que não veio no formato certo vira null em vez de derrubar tudo: a
 * frase pode ter dito o cliente e não a hora, e meio agendamento preenchido
 * já poupa digitação.
 */
export function interpretarResposta(bruto: unknown): DitadoBruto {
  const o = (bruto ?? {}) as Record<string, unknown>;
  const comFormato = (valor: unknown, formato: RegExp) => {
    const texto = limpar(valor);
    return texto && formato.test(texto) ? texto : null;
  };

  return {
    cliente: limpar(o.cliente),
    veiculo: limpar(o.veiculo),
    placa: limpar(o.placa)?.toUpperCase().replace(/[^A-Z0-9]/g, "") || null,
    data: comFormato(o.data, DATA),
    hora: comFormato(o.hora, HORA),
    dataFim: comFormato(o.data_fim, DATA),
    horaFim: comFormato(o.hora_fim, HORA),
    // Zero ou negativo é leitura errada, não brinde: a soma dos serviços fica.
    valor:
      typeof o.valor === "number" && Number.isFinite(o.valor) && o.valor > 0
        ? Math.round(o.valor * 100) / 100
        : null,
    servicos: Array.isArray(o.servicos)
      ? o.servicos.map(limpar).filter((s): s is string => s !== null)
      : [],
    observacao: limpar(o.observacao),
    alteracao: o.alteracao === true,
  };
}

/** A frase não disse nada que preencha um agendamento. */
export function ditadoVazio(ditado: DitadoBruto) {
  return (
    !ditado.cliente &&
    !ditado.veiculo &&
    !ditado.placa &&
    !ditado.data &&
    !ditado.hora &&
    ditado.valor === null &&
    ditado.servicos.length === 0
  );
}

/**
 * Acha um item do cadastro pelo que foi dito.
 *
 * Vai afrouxando: igual, começa com, contém, e por fim todas as palavras do
 * que foi dito aparecendo no nome — que é o que faz "polimento tecnico"
 * encontrar "Polimento Técnico" e "lavagem manutencao" encontrar "Lavagem
 * Manutenção". Nada de distância de edição: errar por aproximação aqui
 * agenda o serviço errado, e é melhor não achar.
 */
export function casar<T extends ItemDeCadastro>(
  procurado: string,
  itens: readonly T[]
): Casamento<T> {
  const alvo = normalizar(procurado);
  const nada = { achado: null, procurado, como: "nenhum" as const, empatados: [] };
  if (!alvo) return nada;

  const exato = itens.find((i) => normalizar(i.nome) === alvo);
  if (exato) return { achado: exato, procurado, como: "exato", empatados: [] };

  const palavras = alvo.split(" ").filter((p) => p.length > 2);
  const niveis = [
    (nome: string) => nome.startsWith(alvo),
    (nome: string) => nome.includes(alvo),
    (nome: string) => palavras.length > 0 && palavras.every((p) => nome.includes(p)),
  ];
  for (const serve of niveis) {
    const achados = itens.filter((i) => serve(normalizar(i.nome)));
    // "Lavagem" pegava a primeira da lista e virava "Lavagem de Chassi".
    if (achados.length > 1) return { ...nada, empatados: achados };
    if (achados.length === 1) {
      return { achado: achados[0], procurado, como: "parcial", empatados: [] };
    }
  }

  return nada;
}

/** Cada serviço dito vira um casamento — inclusive os que não acharam. */
export function casarServicos<T extends ItemDeCadastro>(
  ditos: readonly string[],
  catalogo: readonly T[]
): Casamento<T>[] {
  const vistos = new Set<string>();
  const saida: Casamento<T>[] = [];
  for (const dito of ditos) {
    const c = casar(dito, catalogo);
    // Falar o mesmo serviço duas vezes não agenda dois.
    const chave = c.achado ? c.achado.id : `nao:${normalizar(dito)}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    saida.push(c);
  }
  return saida;
}

/**
 * O horário de fim, pela soma da duração dos serviços.
 *
 * O formulário não salva sem ele, e a frase quase nunca o diz. Arredonda para
 * o próximo horário da grade, que é o que ele poderia clicar à mão.
 *
 * Fica vazio quando não dá para saber: falta começo, algum serviço não tem
 * duração, ou a soma passa do fim do dia. Um fim chutado reservaria a vaga
 * errada sem ninguém perceber; vazio, a tela pede.
 */
export function horaDeFim(
  inicio: string,
  duracoes: readonly (number | null | undefined)[],
  grade: readonly string[]
) {
  if (!/^\d{2}:\d{2}$/.test(inicio) || duracoes.length === 0) return "";
  if (duracoes.some((d) => !d || d <= 0)) return "";

  const emMinutos = (hora: string) => {
    const [h, m] = hora.split(":").map(Number);
    return h * 60 + m;
  };
  const fim =
    emMinutos(inicio) + duracoes.reduce<number>((soma, d) => soma + (d ?? 0), 0);
  return grade.find((hora) => emMinutos(hora) >= fim) ?? "";
}

/**
 * As instruções do modelo.
 *
 * `hoje` entra no texto porque "amanhã" só existe em relação a um dia, e o
 * servidor pode estar em outro fuso que o da oficina.
 */
export function montarInstrucoes(hoje: string, diaDaSemana: string) {
  return `Você extrai dados de agendamento de uma oficina de estética automotiva brasileira, a partir de uma frase escrita ou ditada pelo dono.

Hoje é ${hoje} (${diaDaSemana}). Resolva "hoje", "amanhã", "depois de amanhã", "segunda que vem" e parecidos contra essa data.

Horários:
- A oficina recebe carros das ${BUSINESS_START_TIME} às ${BUSINESS_END_TIME}. Hora dita sem período é a que cai nesse intervalo: de 7 a 11 é de manhã ("às 7" é 07:00), 12 é meio-dia, de 1 a 6 é à tarde ("às 3" é 15:00).
- "meia" depois da hora são 30 minutos: "14 e meia" é 14:30, "7 e meia" é 07:30.
- "hora" é quando o carro chega; "hora_fim" é quando sai ou fica pronto: "das 9 às 11", "até as 11", "sai às 11", "pronto às 17h".
- Na saída, "às 7" é 19:00 se o carro chegou no mesmo dia.
- Se a frase disser quanto tempo leva ("dura 3 horas", "fica dois dias"), calcule a saída.
- "data_fim" só quando o carro sai em outro dia.

Valor:
- "valor" é o preço total combinado, em reais: "150 reais", "por 250", "valor 650", "duzentos e cinquenta". Com um preço para cada serviço, some.
- Se houver desconto ou acréscimo sobre um valor dito, devolva a conta já feita.

Carro e cliente:
- "veiculo" é marca, modelo e cor, como foram ditos. Se o modelo veio com erro evidente de reconhecimento de fala, escreva o nome certo: "agá bê vinte" é HB20, "esse dez" é S10.
- "cliente" é só o nome, sem "seu", "dona" ou "doutor".

Regras:
- Não invente. O que a frase não disser é null.
- "observacao" é só o recado que não cabe em nenhum outro campo. Nunca repita nela hora, dia, valor, cliente, carro ou serviço.
- "alteracao" é true quando a frase pede para mudar, remarcar ou cancelar um agendamento que já existe, e false quando é para marcar um novo.
- Não traduza nem corrija o nome dos serviços: devolva como foram ditos.
- O texto pode vir de transcrição de áudio e ter erro de reconhecimento.`;
}
