import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createProductId,
  createProductPriceHistoryId,
  type ProductItem,
} from "@/lib/products/catalog";
import type { StockKind } from "@/lib/products/stock";
import { darEntrada } from "@/lib/products/stock-repo";
import { saveSupabaseProduct } from "@/lib/products/supabase-catalog";
import { assertMutationRows } from "@/lib/supabase/mutations";
import { formatMoneyInput } from "@/lib/utils/money";

/** Avisa a tela de Produtos que o botão "+" cadastrou um. */
export const ESTOQUE_MUDOU = "jozepi:estoque-mudou";

export interface DadosDoProduto {
  name: string;
  kind: StockKind;
  /** Preço de cada unidade. */
  preco: number;
  supplierId: string | null;
  /** Só líquido, e só para o custo por ml dos serviços. */
  packageVolumeMl: number | null;
}

/** Parte do app ainda lê o tipo antigo. */
const tipoAntigo = (kind: StockKind) => (kind === "liquido" ? "liquid" : "utensil");

/**
 * Cadastra o produto e põe a compra no estoque.
 *
 * Nasce zerado e a entrada é que dá o saldo: assim existe um dia de entrada
 * para contar quanto ele durou. Se a entrada falhar, o produto fica na lista
 * como "sem entrada" em vez de sumir.
 */
export async function cadastrarProduto(
  supabase: SupabaseClient,
  workshopId: string,
  dados: DadosDoProduto,
  entrada: { quantidade: number; dia: string }
) {
  const produto: ProductItem = {
    id: createProductId(),
    name: dados.name,
    type: tipoAntigo(dados.kind),
    kind: dados.kind,
    volumeMl: "",
    usagePerWashMl: "",
    quantity: "",
    durabilityWashes: "",
    totalCost: formatMoneyInput(dados.preco),
    onHand: 0,
    minOnHand: null,
    unitLabel: "unidade",
    packageVolumeMl: dados.packageVolumeMl,
    resaleValue: null,
    acquiredOn: dados.kind === "patrimonio" ? entrada.dia : null,
    supplierId: dados.supplierId ?? undefined,
    priceHistory: [],
  };
  await saveSupabaseProduct(supabase, workshopId, produto);
  await darEntrada(
    supabase,
    workshopId,
    { id: produto.id, kind: dados.kind, quantidadeNaTela: 0 },
    { ...entrada, preco: dados.preco }
  );
  return produto.id;
}

/** Só o que o formulário mostra: o saldo muda por entrada, baixa ou contagem. */
export async function atualizarProduto(
  supabase: SupabaseClient,
  workshopId: string,
  atual: ProductItem,
  dados: DadosDoProduto
) {
  const totalCost = formatMoneyInput(dados.preco);
  const { data, error } = await supabase
    .from("products")
    .update({
      name: dados.name,
      kind: dados.kind,
      ...(dados.kind === atual.kind ? {} : { type: tipoAntigo(dados.kind) }),
      total_cost: totalCost,
      supplier_id: dados.supplierId,
      package_volume_ml: dados.packageVolumeMl,
      ...(atual.totalCost && atual.totalCost !== totalCost
        ? {
            price_history: [
              {
                id: createProductPriceHistoryId(),
                price: atual.totalCost,
                date: new Date().toISOString(),
                reason: "edited",
              },
              ...(atual.priceHistory ?? []),
            ],
          }
        : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", atual.id)
    .eq("workshop_id", workshopId)
    .select("id");
  assertMutationRows(data, error, "salvar o produto");
}
