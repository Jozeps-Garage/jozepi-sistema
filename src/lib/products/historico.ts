import {
  daysBetween,
  type StockKind,
  type StockMovement,
} from "@/lib/products/stock";
import { diaLocal } from "@/lib/utils/format";

/** O que as contas de estoque precisam saber de um produto. */
export interface ProdutoDoEstoque {
  id: string;
  kind: StockKind;
  onHand: number;
  /** Preço de cada unidade no cadastro. */
  preco: number;
  acquiredOn: string | null;
  createdAt: string | null;
}

/** Um carro atendido: o que a conta de valor por carro soma. */
export interface Atendimento {
  id: string;
  veiculoId: string | null;
  /** Dia do atendimento, "2026-12-01". */
  dia: string;
  servicos: string[];
}

export interface SituacaoDoProduto {
  /**
   * `semEntrada`: foi cadastrado, mas nenhuma compra entrou no estoque. É
   * diferente de ter acabado, e a tela pede para completar.
   */
  estado: "tem" | "semEntrada" | "acabou";
  quantidade: number;
  /** Dia da última compra; sem compra registrada, o dia do cadastro. */
  entrou: string | null;
  saiu: string | null;
  ultimaEntrada: StockMovement | null;
}

export interface BaixaDoHistorico {
  movimento: StockMovement;
  entrou: string;
  /** Sem compra registrada: `entrou` é o dia do cadastro. */
  entrouAproximado: boolean;
  /** Quando começou a ser usado: a segunda embalagem só abre quando a
   *  primeira acaba. */
  usadoDesde: string;
  /** Nulo: a compra está com data de depois da saída, e não há o que contar. */
  dias: number | null;
  /** Quanto custou o que saiu. Nulo: não há preço em lugar nenhum. */
  valor: number | null;
  /** O preço veio do cadastro, e não da compra. */
  valorAproximado: boolean;
  carros: number;
  porCarro: number | null;
}

interface Lote {
  dia: string;
  quantidade: number;
  preco: number | null;
  semCompra: boolean;
}

/** O dia em que o produto passou a existir aqui. */
export function diaDoCadastro(
  produto: Pick<ProdutoDoEstoque, "acquiredOn" | "createdAt">
) {
  if (produto.acquiredOn) return produto.acquiredOn;
  return produto.createdAt ? diaLocal(new Date(produto.createdAt)) : null;
}

/** Na ordem em que foram registrados, que é a ordem em que o saldo andou:
 *  uma baixa lançada hoje com data de ontem não muda o passado. */
function porRegistro(movimentos: readonly StockMovement[]) {
  return [...movimentos].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function situacaoDoProduto(
  produto: ProdutoDoEstoque,
  movimentos: readonly StockMovement[]
): SituacaoDoProduto {
  const registrados = porRegistro(movimentos);
  const ultimo = registrados.at(-1) ?? null;
  const maisRecente = (kind: StockMovement["kind"]) =>
    registrados
      .filter((movimento) => movimento.kind === kind)
      .sort((a, b) => a.occurredOn.localeCompare(b.occurredOn))
      .at(-1) ?? null;
  const ultimaEntrada = maisRecente("entrada");
  const zerou = ultimo?.kind === "baixa" && ultimo.balanceAfter === 0;
  // Patrimônio antigo nunca teve contagem: existe até alguém dar baixa.
  const quantidade =
    produto.onHand > 0
      ? produto.onHand
      : produto.kind === "patrimonio" && !zerou
        ? 1
        : 0;

  return {
    estado: quantidade > 0 ? "tem" : ultimo ? "acabou" : "semEntrada",
    quantidade,
    entrou: ultimaEntrada?.occurredOn ?? diaDoCadastro(produto),
    saiu: quantidade > 0 ? null : (maisRecente("baixa")?.occurredOn ?? null),
    ultimaEntrada,
  };
}

/**
 * Quantos carros passaram pela oficina entre a entrada e a saída.
 *
 * Com `servicos`, só os que fizeram algum deles: um vitrificador usado em
 * cinco carros não pode dividir o preço pelos quarenta que só lavaram. O mesmo
 * carro duas vezes no mesmo dia conta uma.
 */
function contarCarros(
  atendimentos: readonly Atendimento[],
  de: string,
  ate: string,
  incluiInicio: boolean,
  servicos: ReadonlySet<string> | undefined
) {
  const carros = new Set<string>();
  for (const atendimento of atendimentos) {
    if (atendimento.dia > ate) continue;
    if (incluiInicio ? atendimento.dia < de : atendimento.dia <= de) continue;
    if (servicos?.size && !atendimento.servicos.some((id) => servicos.has(id))) {
      continue;
    }
    carros.add(`${atendimento.veiculoId ?? atendimento.id}|${atendimento.dia}`);
  }
  return carros.size;
}

/**
 * Cada baixa de um produto com a compra de onde ela veio: quando entrou,
 * quando saiu, quanto durou e quanto custou por carro.
 *
 * O que sai é sempre a unidade mais antiga. Líquido se usa um por vez, então
 * a segunda embalagem conta a partir do dia em que a primeira acabou; pano e
 * ferramenta são usados todos juntos e contam desde a compra.
 */
export function historicoDeBaixas(
  produto: ProdutoDoEstoque,
  movimentos: readonly StockMovement[],
  atendimentos: readonly Atendimento[],
  servicos?: ReadonlySet<string>
): BaixaDoHistorico[] {
  const baixas: BaixaDoHistorico[] = [];
  let lotes: Lote[] = [];
  let ultimaSaida: string | null = null;

  const total = () => lotes.reduce((soma, lote) => soma + lote.quantidade, 0);

  function tirar(quantidade: number) {
    const saiu: Lote[] = [];
    let falta = quantidade;
    for (const lote of lotes) {
      if (falta <= 0) break;
      const parte = Math.min(lote.quantidade, falta);
      saiu.push({ ...lote, quantidade: parte });
      lote.quantidade -= parte;
      falta -= parte;
    }
    lotes = lotes.filter((lote) => lote.quantidade > 0);
    return saiu;
  }

  /** O saldo do banco manda. O que ele tem a mais entrou sem compra; o que tem
   *  a menos saiu sem baixa, e some primeiro quem não tem compra. */
  function acertar(saldo: number, dia: string) {
    const diferenca = saldo - total();
    if (diferenca > 0) {
      const cadastro = diaDoCadastro(produto);
      lotes.unshift({
        dia: cadastro && cadastro < dia ? cadastro : dia,
        quantidade: diferenca,
        preco: null,
        semCompra: true,
      });
    } else if (diferenca < 0) {
      lotes.sort((a, b) => Number(b.semCompra) - Number(a.semCompra));
      tirar(-diferenca);
    }
    lotes.sort((a, b) => a.dia.localeCompare(b.dia));
  }

  for (const movimento of porRegistro(movimentos)) {
    const { kind, quantity, balanceAfter, occurredOn } = movimento;

    if (kind === "revisao") {
      acertar(balanceAfter, occurredOn);
      continue;
    }

    if (kind === "entrada") {
      acertar(Math.max(0, balanceAfter - quantity), occurredOn);
      lotes.push({
        dia: occurredOn,
        quantidade: quantity,
        preco: movimento.unitCost,
        semCompra: false,
      });
      lotes.sort((a, b) => a.dia.localeCompare(b.dia));
      continue;
    }

    acertar(balanceAfter + quantity, occurredOn);
    const saiu = tirar(quantity);
    const entrou = saiu[0]?.dia ?? occurredOn;
    const umPorVez =
      produto.kind === "liquido" &&
      ultimaSaida !== null &&
      ultimaSaida >= entrou &&
      ultimaSaida <= occurredOn;
    const usadoDesde = umPorVez && ultimaSaida ? ultimaSaida : entrou;
    const soma = saiu.reduce(
      (valor, lote) => valor + (lote.preco ?? produto.preco) * lote.quantidade,
      0
    );
    const valor = soma > 0 ? Math.round(soma * 100) / 100 : null;
    const carros = contarCarros(
      atendimentos,
      usadoDesde,
      occurredOn,
      !umPorVez,
      servicos
    );

    baixas.push({
      movimento,
      entrou,
      entrouAproximado: saiu.some((lote) => lote.semCompra),
      usadoDesde,
      dias: usadoDesde > occurredOn ? null : daysBetween(usadoDesde, occurredOn),
      valor,
      valorAproximado: saiu.some((lote) => lote.preco === null),
      carros,
      porCarro: valor !== null && carros > 0 ? valor / carros : null,
    });
    if (!ultimaSaida || occurredOn > ultimaSaida) ultimaSaida = occurredOn;
  }

  return baixas;
}

/** A conta de uma baixa que ainda não foi gravada, para mostrar antes. */
export function preverBaixa(
  produto: ProdutoDoEstoque,
  movimentos: readonly StockMovement[],
  atendimentos: readonly Atendimento[],
  servicos: ReadonlySet<string> | undefined,
  saida: { quantidade: number; dia: string }
) {
  const { quantidade } = situacaoDoProduto(produto, movimentos);
  return historicoDeBaixas(
    produto,
    [
      ...movimentos,
      {
        id: "previa",
        productId: produto.id,
        kind: "baixa",
        quantity: saida.quantidade,
        balanceAfter: Math.max(0, quantidade - saida.quantidade),
        occurredOn: saida.dia,
        notes: null,
        transactionId: null,
        unitCost: null,
        // Depois de tudo o que já existe, em qualquer fuso.
        createdAt: "9999",
      },
    ],
    atendimentos,
    servicos
  ).at(-1)!;
}

/** As ordens da lista de produtos, na sequência em que o botão alterna. */
export const ORDENS_DE_PRODUTOS = [
  { id: "nome", nome: "Nome" },
  { id: "entrada", nome: "Entrada" },
  { id: "preco", nome: "Preço" },
] as const;

export type OrdemDeProdutos = (typeof ORDENS_DE_PRODUTOS)[number]["id"];

/** Nome de A a Z; entrada da mais nova para a mais antiga; preço do maior para
 *  o menor. Empate cai no nome. */
export function ordenarProdutos<
  T extends { name: string; preco: number; entrou: string | null },
>(produtos: readonly T[], ordem: OrdemDeProdutos): T[] {
  const porNome = (a: T, b: T) =>
    a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
  return [...produtos].sort((a, b) => {
    if (ordem === "entrada") {
      return (b.entrou ?? "").localeCompare(a.entrou ?? "") || porNome(a, b);
    }
    if (ordem === "preco") return b.preco - a.preco || porNome(a, b);
    return porNome(a, b);
  });
}
