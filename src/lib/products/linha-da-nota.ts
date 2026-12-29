import { normalizar } from "@/lib/agenda/ditado";
import type { StockKind } from "@/lib/products/stock";
import { combinaComBusca } from "@/lib/utils/busca";

/** O que a linha de uma despesa precisa dizer sobre o estoque. */
export interface LinhaDaNota {
  description: string;
  /** Produto que já existe no estoque. */
  productId: string;
  /** Já resolvida: entrou no estoque ou, sem produto, é serviço. */
  stockApplied?: boolean;
  /** Produto a cadastrar quando a despesa for salva. */
  novoTipo?: StockKind;
}

export interface ProdutoDoCatalogo {
  id: string;
  name: string;
}

export type DestinoDaLinha =
  | "vazia"
  | "servico"
  | "jaEntrou"
  | "novo"
  | "entra"
  | "fora";

/**
 * O produto com este nome, sem ligar para acento nem maiúscula: a nota escreve
 * "PERL CARPRO" e o cadastro "Perl Carpro". Com dois de mesmo nome não há como
 * saber qual é, e a escolha fica para quem está lançando.
 */
export function produtoDeMesmoNome<T extends ProdutoDoCatalogo>(
  nome: string,
  produtos: T[]
): T | null {
  const alvo = normalizar(nome);
  if (!alvo) return null;
  const iguais = produtos.filter((produto) => normalizar(produto.name) === alvo);
  return iguais.length === 1 ? iguais[0] : null;
}

const PALAVRAS_VAZIAS = new Set(["para", "com", "sem", "und", "unid", "cor", "dos", "das"]);

/** Medida e número não dizem de que produto se fala: 500ml serve para muitos. */
function palavrasQueContam(texto: string) {
  return normalizar(texto)
    .split(/[^a-z0-9]+/)
    .filter(
      (palavra) =>
        palavra.length >= 3 && !/^\d/.test(palavra) && !PALAVRAS_VAZIAS.has(palavra)
    );
}

/**
 * O que oferecer para o texto da linha. Primeiro quem tem todas as palavras
 * digitadas; depois quem tem alguma em comum, porque a nota descreve o produto
 * por extenso e o cadastro usa o nome curto. É só sugestão: parecido não liga
 * sozinho.
 */
export function sugerirProdutos<T extends ProdutoDoCatalogo>(
  texto: string,
  produtos: T[],
  limite = 8
): T[] {
  if (!texto.trim()) return produtos.slice(0, limite);

  const diretos = produtos.filter((produto) => combinaComBusca([produto.name], texto));
  const daNota = new Set(palavrasQueContam(texto));
  const parecidos = produtos
    .filter((produto) => !diretos.includes(produto))
    .map((produto) => {
      const palavras = palavrasQueContam(produto.name);
      const comuns = palavras.filter((palavra) => daNota.has(palavra)).length;
      return { produto, comuns, parte: palavras.length ? comuns / palavras.length : 0 };
    })
    .filter((item) => item.comuns > 0)
    .sort((a, b) => b.comuns - a.comuns || b.parte - a.parte)
    .map((item) => item.produto);

  return [...diretos, ...parecidos].slice(0, limite);
}

export function destinoDaLinha(
  linha: LinhaDaNota,
  produtos: ProdutoDoCatalogo[]
): DestinoDaLinha {
  if (linha.stockApplied) return linha.productId ? "jaEntrou" : "servico";
  if (!linha.description.trim()) return "vazia";
  if (linha.novoTipo) return "novo";
  return produtos.some((produto) => produto.id === linha.productId) ? "entra" : "fora";
}

/**
 * O que muda na linha quando o nome é digitado.
 *
 * Quem já entrou no estoque continua ligado: soltar ali viraria "serviço" e a
 * compra perderia o produto. Produto novo ou serviço seguem como estavam, que
 * corrigir uma letra não muda o que a linha é. Nome igual ao de um produto se
 * liga a ele; qualquer outro nome solta a ligação, e a linha avisa.
 */
export function aoDigitarNome(
  linha: LinhaDaNota,
  description: string,
  produtos: ProdutoDoCatalogo[]
): LinhaDaNota {
  if (linha.stockApplied && linha.productId) return { ...linha, description };
  if (!description.trim()) {
    return { description, productId: "", stockApplied: undefined, novoTipo: undefined };
  }
  if (linha.stockApplied) return { ...linha, description };

  const igual = produtoDeMesmoNome(description, produtos);
  if (igual) {
    return { description, productId: igual.id, stockApplied: undefined, novoTipo: undefined };
  }
  return { ...linha, description, productId: "" };
}
