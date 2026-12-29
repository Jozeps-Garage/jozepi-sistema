/**
 * Estoque por embalagem.
 *
 * O modelo antigo guardava volume total e volume restante e desenhava uma
 * barra de consumo que nunca andava — nada descontava estoque ao prestar
 * serviço. Agora o saldo é contagem de embalagem ("3 galões", "12 panos") e só
 * muda por movimento explícito: entrada de compra, baixa ou revisão.
 */

export type StockKind = "liquido" | "utensilio" | "patrimonio";

export const STOCK_KIND_LABEL: Record<StockKind, string> = {
  liquido: "Produto líquido",
  utensilio: "Utensílio",
  patrimonio: "Patrimônio",
};

export const STOCK_KIND_OPTIONS: { value: StockKind; label: string }[] = [
  { value: "liquido", label: "Produto líquido" },
  { value: "utensilio", label: "Utensílio" },
  { value: "patrimonio", label: "Patrimônio" },
];

export type MovementKind = "entrada" | "baixa" | "revisao";

export interface StockItem {
  id: string;
  name: string;
  kind: StockKind;
  /** Quantas embalagens/unidades há. Patrimônio ignora. */
  onHand: number;
  /** Abaixo disso o painel avisa. Nulo: não avisa. */
  minOnHand: number | null;
  /** Como você chama a embalagem: galão, frasco, pano. */
  unitLabel: string;
  /** Tamanho de uma embalagem, em ml. Só líquido. */
  packageVolumeMl: number | null;
  /** Custo de uma embalagem/unidade. */
  unitCost: number;
  /** Quanto o equipamento vale hoje. Só patrimônio. */
  resaleValue: number | null;
  acquiredOn: string | null;
  supplierId: string | null;
  photoUrl: string | null;
}

export interface StockMovement {
  id: string;
  productId: string;
  kind: MovementKind;
  quantity: number;
  balanceAfter: number;
  occurredOn: string;
  notes: string | null;
  transactionId: string | null;
  /** Quanto custou cada unidade nesta entrada. Nulo em baixa e revisão. */
  unitCost: number | null;
  createdAt: string;
}

/**
 * Saldo depois de um movimento. Revisão não soma nem subtrai: ela afirma o
 * saldo contado, que é o ponto de fazer a contagem.
 */
export function balanceAfterMovement(
  current: number,
  kind: MovementKind,
  quantity: number
) {
  if (kind === "revisao") return Math.max(0, quantity);
  if (kind === "entrada") return current + quantity;
  return Math.max(0, current - quantity);
}

export function daysBetween(from: string, to: string) {
  const start = Date.parse(`${from}T00:00:00`);
  const end = Date.parse(`${to}T00:00:00`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.max(0, Math.round((end - start) / 86_400_000));
}

export function formatDuration(days: number) {
  if (days === 0) return "no mesmo dia";
  if (days === 1) return "1 dia";
  if (days < 30) return `${days} dias`;
  const months = Math.floor(days / 30);
  const rest = days % 30;
  const monthPart = months === 1 ? "1 mês" : `${months} meses`;
  if (rest === 0) return monthPart;
  return `${monthPart} e ${rest === 1 ? "1 dia" : `${rest} dias`}`;
}
