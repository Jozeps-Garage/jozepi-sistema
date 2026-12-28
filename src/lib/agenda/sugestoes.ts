import { normalizar } from "@/lib/agenda/ditado";

/**
 * Sugerir enquanto ele digita a frase do agendamento.
 *
 * A frase é lida por vírgulas — "cliente, veículo, quando, serviços" — e o
 * que vale é o pedaço depois da última vírgula, que é onde o dedo está. O
 * primeiro pedaço busca clientes; os seguintes, serviços e os carros daquele
 * cliente.
 *
 * Por que a posição importa: "Gol" é carro e "Polimento" é serviço, mas
 * "Silva" só pode ser gente. Buscar tudo em todo lugar devolveria o serviço
 * errado no lugar do nome e faria o dedo trabalhar mais, não menos.
 */

export type TipoDeSugestao = "cliente" | "veiculo" | "servico";

export interface Candidato {
  id: string;
  nome: string;
  tipo: TipoDeSugestao;
  /** Só para veículo: de quem é, para só sugerir os do cliente da frase. */
  donoId?: string;
  /** Segunda linha da opção: placa do carro, categoria do serviço. */
  detalhe?: string;
  /** O número à direita, que é o preço no caso do serviço. */
  valor?: string;
}

export interface Sugestao extends Candidato {
  /** Menor é melhor: 0 começa com o que foi digitado, 1 apenas contém. */
  peso: number;
}

export interface PedacoAtual {
  /** Onde o pedaço começa dentro da frase. */
  inicio: number;
  /** O que foi digitado nele, sem espaço nas pontas. */
  termo: string;
  /** 0 é antes da primeira vírgula. */
  indice: number;
}

/** O pedaço em que o dedo está: tudo depois da última vírgula. */
export function pedacoAtual(frase: string): PedacoAtual {
  const corte = frase.lastIndexOf(",");
  const inicio = corte + 1;
  return {
    inicio,
    termo: frase.slice(inicio).trim(),
    indice: corte === -1 ? 0 : frase.slice(0, corte + 1).split(",").length - 1,
  };
}

/**
 * O cliente que a frase já nomeou, para saber de quem são os carros.
 *
 * Olha só o primeiro pedaço: é onde o nome fica, e é o que ele acabou de
 * escolher na lista.
 */
export function clienteDaFrase(
  frase: string,
  clientes: readonly Candidato[]
): Candidato | null {
  const primeiro = frase.split(",")[0]?.trim() ?? "";
  if (!primeiro) return null;
  const alvo = normalizar(primeiro);
  return (
    clientes.find((c) => normalizar(c.nome) === alvo) ??
    clientes.find((c) => normalizar(c.nome).startsWith(alvo)) ??
    null
  );
}

/**
 * As sugestões para o que está sendo digitado agora.
 *
 * Menos de duas letras não sugere nada: uma lista inteira aberta sozinha
 * atrapalha mais do que ajuda, e ele costuma saber o nome que vai escrever.
 */
export function sugerir(
  frase: string,
  cadastro: {
    clientes: readonly Candidato[];
    veiculos: readonly Candidato[];
    servicos: readonly Candidato[];
  }
): Sugestao[] {
  const pedaco = pedacoAtual(frase);
  const alvo = normalizar(pedaco.termo);
  if (alvo.length < 2) return [];

  let pool: readonly Candidato[];
  if (pedaco.indice === 0) {
    pool = cadastro.clientes;
  } else {
    const dono = clienteDaFrase(frase, cadastro.clientes);
    // Carro de outro cliente não serve: só confundiria.
    const carros = dono
      ? cadastro.veiculos.filter((v) => v.donoId === dono.id)
      : [];
    pool = [...cadastro.servicos, ...carros];
  }

  // Já escrito antes na frase não se repete.
  const jaDitos = new Set(
    frase
      .split(",")
      .slice(0, Math.max(0, pedaco.indice))
      .map((p) => normalizar(p))
      .filter(Boolean)
  );

  const achados: Sugestao[] = [];
  for (const c of pool) {
    const nome = normalizar(c.nome);
    if (jaDitos.has(nome)) continue;
    if (nome.startsWith(alvo)) achados.push({ ...c, peso: 0 });
    else if (nome.includes(alvo)) achados.push({ ...c, peso: 1 });
  }

  achados.sort(
    (a, b) => a.peso - b.peso || a.nome.localeCompare(b.nome, "pt-BR")
  );
  // Devolve todas: a tela mostra as primeiras e diz quantas existem ao todo,
  // que é o que avisa quando vale escrever mais uma letra.
  return achados;
}

/** O rótulo do que está sendo oferecido agora, para o cabeçalho da lista. */
export function tituloDaLista(frase: string) {
  return pedacoAtual(frase).indice === 0
    ? "Clientes encontrados"
    : "Serviços e carros encontrados";
}

/**
 * O resto da palavra, para aparecer em cinza na frente do que ele digitou.
 *
 * Só quando o nome **começa** com o que foi escrito: completar no meio da
 * palavra daria texto que não bate com a letra que ele está vendo.
 */
export function completarSozinho(frase: string, sugestoes: readonly Sugestao[]) {
  const primeira = sugestoes[0];
  if (!primeira || primeira.peso !== 0) return "";
  const { termo } = pedacoAtual(frase);
  if (!termo) return "";
  // Fatia pelo tamanho do que foi digitado, para o cinza manter os acentos e
  // a caixa do cadastro em vez dos que ele digitou.
  return primeira.nome.slice(termo.length);
}

/** Troca o pedaço que está sendo digitado pelo nome escolhido. */
export function aplicar(frase: string, escolhida: Candidato) {
  const { inicio } = pedacoAtual(frase);
  const antes = frase.slice(0, inicio);
  const separador = antes && !antes.endsWith(" ") ? " " : "";
  return `${antes}${separador}${escolhida.nome}, `;
}
