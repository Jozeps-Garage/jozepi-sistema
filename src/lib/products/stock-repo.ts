import type { SupabaseClient } from "@supabase/supabase-js";
import {
  balanceAfterMovement,
  type MovementKind,
  type StockItem,
  type StockKind,
  type StockMovement,
} from "@/lib/products/stock";
import type { Atendimento } from "@/lib/products/historico";
import { assertMutationRows } from "@/lib/supabase/mutations";
import { diaLocal } from "@/lib/utils/format";
import { formatMoneyInput } from "@/lib/utils/money";

const STOCK_SELECT =
  "id, name, kind, on_hand, min_on_hand, unit_label, package_volume_ml, resale_value, acquired_on, total_cost, supplier_id, photo_url, type, volume_ml, quantity";

const MOVEMENT_SELECT =
  "id, product_id, kind, quantity, balance_after, occurred_on, notes, transaction_id, unit_cost, created_at";

/** Sem a 047 as colunas não existem; a tela avisa em vez de quebrar. */
export function isMissingStockColumn(error: { message?: string } | null) {
  const message = error?.message?.toLowerCase() ?? "";
  return (
    message.includes("on_hand") ||
    message.includes("unit_label") ||
    message.includes("package_volume_ml") ||
    message.includes("stock_movements") ||
    message.includes("\"kind\"")
  );
}

function text(value: unknown) {
  return typeof value === "string" ? value : "";
}

function numberOrNull(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** O custo vem como texto em formato BR ("1.234,56") do modelo antigo. */
function moneyFromText(value: unknown) {
  if (typeof value === "number") return value;
  const raw = text(value).trim();
  if (!raw) return 0;
  const parsed = Number(raw.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
}

function kindFromRow(row: Record<string, unknown>): StockKind {
  const kind = text(row.kind);
  if (kind === "liquido" || kind === "utensilio" || kind === "patrimonio") {
    return kind;
  }
  // Linha que a 047 não alcançou: cai pelo tipo antigo.
  return text(row.type) === "liquid" ? "liquido" : "utensilio";
}

export function stockItemFromRow(row: Record<string, unknown>): StockItem {
  const kind = kindFromRow(row);
  return {
    id: String(row.id),
    name: text(row.name),
    kind,
    onHand: numberOrNull(row.on_hand) ?? 0,
    minOnHand: numberOrNull(row.min_on_hand),
    unitLabel: text(row.unit_label) || (kind === "liquido" ? "frasco" : "unidade"),
    packageVolumeMl: numberOrNull(row.package_volume_ml),
    unitCost: moneyFromText(row.total_cost),
    resaleValue: numberOrNull(row.resale_value),
    acquiredOn: text(row.acquired_on) || null,
    supplierId: text(row.supplier_id) || null,
    photoUrl: text(row.photo_url) || null,
  };
}

export async function loadStockItems(
  supabase: SupabaseClient,
  workshopId: string
): Promise<StockItem[]> {
  const { data, error } = await supabase
    .from("products")
    .select(STOCK_SELECT)
    .eq("workshop_id", workshopId)
    .order("name", { ascending: true });

  if (error) throw new Error(error.message);
  return ((data as Record<string, unknown>[] | null) ?? []).map(stockItemFromRow);
}

export function movementFromRow(row: Record<string, unknown>): StockMovement {
  return {
    id: String(row.id),
    productId: String(row.product_id),
    kind: text(row.kind) as MovementKind,
    quantity: numberOrNull(row.quantity) ?? 0,
    balanceAfter: numberOrNull(row.balance_after) ?? 0,
    occurredOn: text(row.occurred_on),
    notes: text(row.notes) || null,
    transactionId: text(row.transaction_id) || null,
    unitCost: numberOrNull(row.unit_cost),
    createdAt: text(row.created_at),
  };
}

/** O Supabase devolve no máximo mil linhas por vez, sem avisar que cortou. */
const LINHAS_POR_VEZ = 1000;

async function lerTudo(
  pagina: (
    de: number,
    ate: number
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>
) {
  const linhas: Record<string, unknown>[] = [];
  for (let de = 0; ; de += LINHAS_POR_VEZ) {
    const { data, error } = await pagina(de, de + LINHAS_POR_VEZ - 1);
    if (error) throw new Error(error.message);
    const lote = (data as Record<string, unknown>[] | null) ?? [];
    linhas.push(...lote);
    if (lote.length < LINHAS_POR_VEZ) return linhas;
  }
}

/** Todos os movimentos, separados por produto. */
export async function loadMovementsByProduct(
  supabase: SupabaseClient,
  workshopId: string
): Promise<Map<string, StockMovement[]>> {
  const linhas = await lerTudo((de, ate) =>
    supabase
      .from("stock_movements")
      .select(MOVEMENT_SELECT)
      .eq("workshop_id", workshopId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(de, ate)
  );

  const porProduto = new Map<string, StockMovement[]>();
  for (const movimento of linhas.map(movementFromRow)) {
    const lista = porProduto.get(movimento.productId);
    if (lista) lista.push(movimento);
    else porProduto.set(movimento.productId, [movimento]);
  }
  return porProduto;
}

/** Os carros já entregues, para dividir o preço de um produto por eles. */
export async function loadAtendimentos(
  supabase: SupabaseClient,
  workshopId: string
): Promise<Atendimento[]> {
  const linhas = await lerTudo((de, ate) =>
    supabase
      .from("service_orders")
      .select("id, vehicle_id, scheduled_date, service_order_items(service_id)")
      .eq("workshop_id", workshopId)
      .eq("status", "finalizada")
      .not("scheduled_date", "is", null)
      .order("id", { ascending: true })
      .range(de, ate)
  );

  return linhas.map((linha) => ({
    id: String(linha.id),
    veiculoId: text(linha.vehicle_id) || null,
    dia: text(linha.scheduled_date).slice(0, 10),
    servicos: ((linha.service_order_items as { service_id: string }[] | null) ?? [])
      .map((item) => item.service_id),
  }));
}

export interface MovementInput {
  productId: string;
  kind: MovementKind;
  /** Entrada/baixa: quanto mexeu. Revisão: o saldo contado. */
  quantity: number;
  occurredOn: string;
  notes?: string | null;
  transactionId?: string | null;
  /** Quanto custou cada unidade. Só faz sentido em entrada. */
  unitCost?: number | null;
  /** Tamanho da embalagem comprada, em ml. Só preenche quem ainda não tem. */
  packageVolumeMl?: number | null;
}

/**
 * Grava o movimento e deixa o saldo do produto de acordo.
 *
 * O saldo fica nas duas pontas de propósito: em `products.on_hand`, para a
 * lista ler sem somar a história toda, e em `balance_after`, para o histórico
 * não depender de recalcular a cadeia inteira.
 */
export async function recordMovement(
  supabase: SupabaseClient,
  workshopId: string,
  currentOnHand: number,
  input: MovementInput,
  currentPackageVolumeMl?: number | null
): Promise<number> {
  const balance = balanceAfterMovement(currentOnHand, input.kind, input.quantity);

  const { data: movimento, error: movementError } = await supabase
    .from("stock_movements")
    .insert({
      workshop_id: workshopId,
      product_id: input.productId,
      kind: input.kind,
      quantity: input.quantity,
      balance_after: balance,
      occurred_on: input.occurredOn,
      notes: input.notes?.trim() || null,
      transaction_id: input.transactionId ?? null,
      unit_cost: input.unitCost ?? null,
    })
    .select("id")
    .single();

  if (movementError) throw new Error(movementError.message);

  // A compra também é o preço mais recente do produto. Quem cria o produto
  // pelo dropdown da despesa escolhe a categoria antes de digitar o valor, e
  // o cadastro nasceria em R$ 0,00 para sempre.
  // Formato BR de propósito: o cadastro lê "." como separador de milhar, e
  // gravar "110.00" viraria R$ 11.000,00 na próxima leitura.
  const priceUpdate =
    input.kind === "entrada" && input.unitCost && input.unitCost > 0
      ? { total_cost: formatMoneyInput(input.unitCost) }
      : {};

  // O volume da embalagem só entra se o cadastro ainda não souber: a nota diz
  // o que foi comprado desta vez, e o cadastro manda sobre o que o produto é.
  const volumeUpdate =
    input.kind === "entrada" &&
    input.packageVolumeMl &&
    input.packageVolumeMl > 0 &&
    !currentPackageVolumeMl
      ? { package_volume_ml: input.packageVolumeMl }
      : {};

  const { data: produto, error: productError } = await supabase
    .from("products")
    .update({
      on_hand: balance,
      ...priceUpdate,
      ...volumeUpdate,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.productId)
    .eq("workshop_id", workshopId)
    .select("id");

  try {
    assertMutationRows(produto, productError, "atualizar o estoque");
  } catch (erro) {
    // Sem o saldo, o movimento também não vale: ficando, quem tentasse de novo
    // registraria a mesma compra duas vezes.
    await supabase
      .from("stock_movements")
      .delete()
      .eq("id", (movimento as { id: string }).id)
      .eq("workshop_id", workshopId);
    throw erro;
  }
  return balance;
}

/** O saldo de agora no banco: a tela pode estar aberta desde ontem. */
async function saldoAtual(
  supabase: SupabaseClient,
  workshopId: string,
  productId: string
) {
  const { data, error } = await supabase
    .from("products")
    .select("on_hand")
    .eq("id", productId)
    .eq("workshop_id", workshopId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Este produto não existe mais. Recarregue a página.");
  return numberOrNull((data as { on_hand: unknown }).on_hand) ?? 0;
}

/**
 * `quantidadeNaTela` cobre o patrimônio antigo, que nunca teve contagem: no
 * banco ele está em zero, e na tela é uma peça.
 */
type ProdutoComSaldo = { id: string; kind: StockKind; quantidadeNaTela: number };

async function saldoDoProduto(
  supabase: SupabaseClient,
  workshopId: string,
  produto: ProdutoComSaldo
) {
  const saldo = await saldoAtual(supabase, workshopId, produto.id);
  return saldo === 0 && produto.kind === "patrimonio"
    ? produto.quantidadeNaTela
    : saldo;
}

export async function darEntrada(
  supabase: SupabaseClient,
  workshopId: string,
  produto: ProdutoComSaldo,
  entrada: { quantidade: number; preco: number; dia: string }
) {
  await recordMovement(
    supabase,
    workshopId,
    await saldoDoProduto(supabase, workshopId, produto),
    {
      productId: produto.id,
      kind: "entrada",
      quantity: entrada.quantidade,
      occurredOn: entrada.dia,
      unitCost: entrada.preco || null,
    }
  );
}

export async function darBaixa(
  supabase: SupabaseClient,
  workshopId: string,
  produto: ProdutoComSaldo,
  baixa: { quantidade: number; dia: string; motivo: string }
) {
  const saldo = await saldoDoProduto(supabase, workshopId, produto);
  if (baixa.quantidade > saldo) {
    throw new Error(
      saldo === 0
        ? "Este produto já saiu do estoque. Recarregue a página."
        : `Só ${saldo === 1 ? "resta 1" : `restam ${saldo}`} no estoque.`
    );
  }
  await recordMovement(supabase, workshopId, saldo, {
    productId: produto.id,
    kind: "baixa",
    quantity: baixa.quantidade,
    occurredOn: baixa.dia,
    notes: baixa.motivo,
  });
}

/** Grava a contagem certa quando a quantidade foi corrigida no cadastro. */
export async function corrigirQuantidade(
  supabase: SupabaseClient,
  workshopId: string,
  productId: string,
  quantidade: number
) {
  await recordMovement(supabase, workshopId, 0, {
    productId,
    kind: "revisao",
    quantity: quantidade,
    occurredOn: diaLocal(),
    notes: "Quantidade corrigida no cadastro",
  });
}

/**
 * Troca o dia ou o preço da última compra.
 *
 * Movimento não se edita no banco: grava o certo e apaga o errado, nessa
 * ordem, para uma falha no meio não perder a compra. O registro novo herda o
 * lugar do antigo na fila, senão o saldo se contaria fora de ordem.
 */
export async function corrigirEntrada(
  supabase: SupabaseClient,
  workshopId: string,
  produto: { id: string; quantidade: number; createdAt: string | null },
  anterior: StockMovement | null,
  entrada: { preco: number; dia: string }
) {
  const { error } = await supabase.from("stock_movements").insert({
    workshop_id: workshopId,
    product_id: produto.id,
    kind: "entrada",
    quantity: anterior?.quantity ?? produto.quantidade,
    balance_after: anterior?.balanceAfter ?? produto.quantidade,
    occurred_on: entrada.dia,
    unit_cost: entrada.preco || null,
    notes: anterior?.notes ?? null,
    transaction_id: anterior?.transactionId ?? null,
    ...((anterior?.createdAt ?? produto.createdAt)
      ? { created_at: anterior?.createdAt ?? produto.createdAt }
      : {}),
  });
  if (error) throw new Error(error.message);
  if (anterior) await apagarMovimento(supabase, workshopId, anterior.id);
}

async function apagarMovimento(
  supabase: SupabaseClient,
  workshopId: string,
  movementId: string
) {
  const { data, error } = await supabase
    .from("stock_movements")
    .delete()
    .eq("id", movementId)
    .eq("workshop_id", workshopId)
    .select("id");
  assertMutationRows(data, error, "apagar o registro");
}

/**
 * Desfaz uma baixa: o registro some e o que saiu volta para o estoque.
 *
 * `devolver` é falso quando a quantidade foi contada depois desta baixa: a
 * contagem já diz quanto há, e somar de novo inventaria uma unidade.
 */
export async function desfazerBaixa(
  supabase: SupabaseClient,
  workshopId: string,
  baixa: StockMovement,
  devolver: boolean
) {
  const saldo = await saldoAtual(supabase, workshopId, baixa.productId);
  await apagarMovimento(supabase, workshopId, baixa.id);
  if (!devolver) return;

  const { data, error } = await supabase
    .from("products")
    .update({
      on_hand: saldo + baixa.quantity,
      updated_at: new Date().toISOString(),
    })
    .eq("id", baixa.productId)
    .eq("workshop_id", workshopId)
    .select("id");
  assertMutationRows(data, error, "devolver o produto ao estoque");
}
