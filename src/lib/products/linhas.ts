import {
  parseMoney,
  type ProductItem,
  type ServiceProductUsage,
} from "@/lib/products/catalog";
import {
  situacaoDoProduto,
  type ProdutoDoEstoque,
  type SituacaoDoProduto,
} from "@/lib/products/historico";
import type { StockKind, StockMovement } from "@/lib/products/stock";

/** Um produto com tudo o que as telas de estoque perguntam sobre ele. */
export interface LinhaDeProduto extends ProdutoDoEstoque {
  name: string;
  /** Dia da última entrada, repetido aqui para a ordenação. */
  entrou: string | null;
  situacao: SituacaoDoProduto;
  movimentos: StockMovement[];
  /** Serviços que gastam este produto, pela precificação. */
  servicos: ReadonlySet<string>;
  produto: ProductItem;
}

function precoDoCadastro(produto: ProductItem) {
  try {
    return parseMoney(produto.totalCost || "0");
  } catch {
    return 0;
  }
}

export function tipoDoProduto(produto: ProductItem): StockKind {
  return produto.kind ?? (produto.type === "liquid" ? "liquido" : "utensilio");
}

export function montarLinhas(
  produtos: readonly ProductItem[],
  movimentos: ReadonlyMap<string, StockMovement[]>,
  usosPorServico: Record<string, ServiceProductUsage[]>
): LinhaDeProduto[] {
  const servicosPorProduto = new Map<string, Set<string>>();
  for (const [servico, usos] of Object.entries(usosPorServico)) {
    for (const { productId } of usos) {
      if (!productId) continue;
      const servicos = servicosPorProduto.get(productId) ?? new Set<string>();
      servicosPorProduto.set(productId, servicos.add(servico));
    }
  }

  return produtos.map((produto) => {
    const base: ProdutoDoEstoque = {
      id: produto.id,
      kind: tipoDoProduto(produto),
      onHand: produto.onHand ?? 0,
      preco: precoDoCadastro(produto),
      acquiredOn: produto.acquiredOn ?? null,
      createdAt: produto.createdAt ?? null,
    };
    const doProduto = movimentos.get(produto.id) ?? [];
    const situacao = situacaoDoProduto(base, doProduto);
    return {
      ...base,
      name: produto.name,
      entrou: situacao.entrou,
      situacao,
      movimentos: doProduto,
      servicos: servicosPorProduto.get(produto.id) ?? new Set<string>(),
      produto,
    };
  });
}
