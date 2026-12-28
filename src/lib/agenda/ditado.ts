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
  /** HH:MM em 24h. */
  hora: string | null;
  servicos: string[];
  observacao: string | null;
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
  const data = limpar(o.data);
  const hora = limpar(o.hora);

  return {
    cliente: limpar(o.cliente),
    veiculo: limpar(o.veiculo),
    placa: limpar(o.placa)?.toUpperCase().replace(/[^A-Z0-9]/g, "") || null,
    data: data && DATA.test(data) ? data : null,
    hora: hora && HORA.test(hora) ? hora : null,
    servicos: Array.isArray(o.servicos)
      ? o.servicos.map(limpar).filter((s): s is string => s !== null)
      : [],
    observacao: limpar(o.observacao),
  };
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
  if (!alvo) return { achado: null, procurado, como: "nenhum" };

  const exato = itens.find((i) => normalizar(i.nome) === alvo);
  if (exato) return { achado: exato, procurado, como: "exato" };

  const comeca = itens.find((i) => normalizar(i.nome).startsWith(alvo));
  if (comeca) return { achado: comeca, procurado, como: "parcial" };

  const contem = itens.find((i) => normalizar(i.nome).includes(alvo));
  if (contem) return { achado: contem, procurado, como: "parcial" };

  const palavras = alvo.split(" ").filter((p) => p.length > 2);
  if (palavras.length > 0) {
    const porPalavra = itens.find((i) => {
      const nome = normalizar(i.nome);
      return palavras.every((p) => nome.includes(p));
    });
    if (porPalavra) return { achado: porPalavra, procurado, como: "parcial" };
  }

  return { achado: null, procurado, como: "nenhum" };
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

/** A placa é a identificação mais segura; o nome do veículo só se não houver. */
export function casarVeiculo<T extends ItemDeCadastro & { placa?: string | null }>(
  bruto: DitadoBruto,
  veiculos: readonly T[]
): Casamento<T> {
  if (bruto.placa) {
    const soLetras = (p: string) => p.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const porPlaca = veiculos.find(
      (v) => v.placa && soLetras(v.placa) === bruto.placa
    );
    if (porPlaca) return { achado: porPlaca, procurado: bruto.placa, como: "exato" };
  }
  if (bruto.veiculo) return casar(bruto.veiculo, veiculos);
  return { achado: null, procurado: bruto.placa ?? "", como: "nenhum" };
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

Devolva SOMENTE um objeto JSON, sem texto em volta, com estas chaves:
- "cliente": nome da pessoa, como foi dito, ou null
- "veiculo": marca e modelo, ou null
- "placa": a placa, só letras e números, ou null
- "data": "AAAA-MM-DD", ou null se a frase não disser
- "hora": "HH:MM" em 24 horas, ou null
- "servicos": lista com o nome de cada serviço citado, como foi dito; [] se nenhum
- "observacao": qualquer recado solto da frase, ou null

Regras:
- Não invente. O que a frase não disser é null.
- "meio-dia" é 12:00, "meia" depois da hora é 30 minutos ("14 e meia" é 14:30).
- Hora sem período, entre 1 e 7, é à tarde: "3h" é 15:00. De 8 a 12, é de manhã.
- Não traduza nem corrija o nome dos serviços: devolva como foram ditos.
- O texto pode vir de transcrição de áudio e ter erro de reconhecimento.`;
}
