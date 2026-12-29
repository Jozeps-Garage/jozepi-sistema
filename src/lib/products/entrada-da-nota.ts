import type { SupabaseClient } from "@supabase/supabase-js";
import { produtoDeMesmoNome, type LinhaDaNota } from "@/lib/products/linha-da-nota";
import { productFromInvoiceLine } from "@/lib/products/stock-entry";
import type { StockItem } from "@/lib/products/stock";
import { loadStockItems, recordMovement } from "@/lib/products/stock-repo";
import { saveSupabaseProduct } from "@/lib/products/supabase-catalog";
import { lerNumeroDigitado } from "@/lib/utils/money";

/** A linha da despesa como está no formulário: tudo em texto. */
export interface LinhaComprada extends LinhaDaNota {
  quantity: string;
  unitAmount: string;
  volumeMl: string;
}

type ProdutoNoEstoque = Pick<
  StockItem,
  "id" | "name" | "onHand" | "packageVolumeMl"
>;

export interface EntradaDaNota<T> {
  linhas: T[];
  /** Alguma linha mudou e a despesa precisa ser gravada de novo. */
  mudou: boolean;
  /** O que ficou de fora e por quê; nulo quando tudo entrou. */
  falha: string | null;
}

const esperaEntrar = (linha: LinhaDaNota) =>
  !linha.stockApplied &&
  Boolean(linha.productId || (linha.novoTipo && linha.description.trim()));

const mensagemDe = (erro: unknown) =>
  erro instanceof Error ? erro.message : "erro desconhecido";

/**
 * Leva as linhas da nota para o estoque, depois de a despesa estar salva.
 *
 * Uma linha que falha não segura as outras, e o produto que ela chegou a
 * cadastrar fica ligado a ela: sem isso ele aparecia em Produtos como "sem
 * entrada", solto da compra, e salvar a despesa de novo não completava nada.
 */
export async function porNotaNoEstoque<T extends LinhaComprada>(
  supabase: SupabaseClient,
  workshopId: string,
  compra: {
    transactionId: string;
    linhas: T[];
    dia: string;
    supplierId: string | null;
  }
): Promise<EntradaDaNota<T>> {
  if (!compra.linhas.some(esperaEntrar)) {
    return { linhas: compra.linhas, mudou: false, falha: null };
  }

  let estoque: ProdutoNoEstoque[];
  try {
    // Saldo do banco, não da tela: a lista do lançamento não acompanha baixa
    // nem conferência feitas em Produtos com a despesa aberta.
    estoque = await loadStockItems(supabase, workshopId);
  } catch (erro) {
    return {
      linhas: compra.linhas,
      mudou: false,
      falha: `Nenhum produto dela entrou no estoque (${mensagemDe(erro)}).`,
    };
  }

  const linhas: T[] = [];
  const falhas: string[] = [];
  let mudou = false;

  for (const original of compra.linhas) {
    if (!esperaEntrar(original)) {
      linhas.push(original);
      continue;
    }

    let linha = original;
    const nome = linha.description.trim() || "Produto sem nome";
    const quantidade = lerNumeroDigitado(linha.quantity) ?? 1;
    const preco = lerNumeroDigitado(linha.unitAmount);
    const volume = lerNumeroDigitado(linha.volumeMl);

    try {
      if (quantidade <= 0) throw new Error("a quantidade está zerada");

      let produto = linha.productId
        ? estoque.find((item) => item.id === linha.productId)
        : // Já cadastrado por outra linha da mesma nota, ou por fora.
          produtoDeMesmoNome(linha.description, estoque);

      if (!produto && linha.novoTipo) {
        const novo = productFromInvoiceLine({
          name: linha.description,
          quantity: 1,
          volumeMl: volume ?? 0,
          unitAmount: preco ?? 0,
          kind: linha.novoTipo,
          purchaseDate: compra.dia,
          supplierId: compra.supplierId ?? undefined,
        });
        await saveSupabaseProduct(supabase, workshopId, novo);
        produto = {
          id: novo.id,
          name: novo.name,
          onHand: 0,
          packageVolumeMl: novo.packageVolumeMl ?? null,
        };
        estoque.push(produto);
      }
      if (!produto) throw new Error("o produto não existe mais");

      if (linha.productId !== produto.id) {
        linha = { ...linha, productId: produto.id, novoTipo: undefined };
        mudou = true;
      }

      // O saldo novo fica na lista: a nota pode trazer o mesmo produto em duas
      // linhas, e a segunda soma sobre a primeira.
      produto.onHand = await recordMovement(
        supabase,
        workshopId,
        produto.onHand,
        {
          productId: produto.id,
          kind: "entrada",
          quantity: quantidade,
          occurredOn: compra.dia,
          unitCost: preco || null,
          packageVolumeMl: volume || null,
          transactionId: compra.transactionId,
          notes: "Compra lançada na despesa",
        },
        produto.packageVolumeMl
      );
      linha = { ...linha, stockApplied: true };
      mudou = true;
    } catch (erro) {
      falhas.push(`${nome} (${mensagemDe(erro)})`);
    }
    linhas.push(linha);
  }

  return {
    linhas,
    mudou,
    falha:
      falhas.length > 0
        ? `${falhas.length === 1 ? "Não entrou" : "Não entraram"} no estoque: ${falhas.join("; ")}.`
        : null,
  };
}
