import {
  calculateServiceUsageCost,
  type ProductItem,
  type ServiceProductUsage,
} from "@/lib/products/catalog";

/** O que a tela de Serviços precisa saber de um serviço do banco. */
export interface ServiceItem {
  id: string;
  workshop_id: string;
  name: string;
  description: string | null;
  price: number | string;
  duration_minutes: number | null;
  active: boolean;
  category?: string | null;
}

export type CatalogKind = "coating" | "stage" | "servico";

export function categoriaDoServico(service: Pick<ServiceItem, "category">) {
  return service.category?.trim() || "Outros";
}

export function kindFromCategory(category: string): CatalogKind {
  const normalized = category.trim().toLowerCase();
  if (normalized === "coating") return "coating";
  if (normalized === "stage" || normalized === "stages") return "stage";
  return "servico";
}

export function categoryFromKind(kind: CatalogKind) {
  if (kind === "coating") return "Coating";
  if (kind === "stage") return "Stages";
  return "Outros";
}

/**
 * O custo somado, já em centavos inteiros: com a fração escondida, a tela
 * mostrava R$ 250,00 menos R$ 48,78 dando R$ 201,23.
 */
export function custoDoServico(
  usages: readonly ServiceProductUsage[],
  products: ProductItem[]
) {
  const total = usages.reduce(
    (soma, usage) => soma + calculateServiceUsageCost(usage, products),
    0
  );
  return Math.round(total * 100) / 100;
}

export function formatDuration(minutes: number | null) {
  if (!minutes) return "";

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours === 0) return `${remainingMinutes} min`;
  if (remainingMinutes === 0) return `${hours}h`;
  return `${hours}h${String(remainingMinutes).padStart(2, "0")}`;
}

/**
 * De meia em meia hora até 8h, mais a duração que o serviço já tem: sem ela,
 * um serviço de 45 minutos criado pelo celular abria com o campo vazio.
 */
export function opcoesDeDuracao(atual: number) {
  const minutos = Array.from({ length: 16 }, (_, i) => 30 + i * 30);
  if (atual > 0 && !minutos.includes(atual)) minutos.push(atual);
  return minutos
    .sort((a, b) => a - b)
    .map((valor) => ({ value: String(valor), label: formatDuration(valor) }));
}

/**
 * A lista em blocos: coating, stages, serviços e, no fim, os desativados.
 *
 * O bloco diz o que a etiqueta repetia em cada linha, e quem está desativado
 * sai do meio dos que ele vende.
 */
export function agruparServicos<T extends Pick<ServiceItem, "category" | "active" | "name">>(
  services: readonly T[]
) {
  const doTipo = (kind: CatalogKind) =>
    services.filter((s) => s.active && kindFromCategory(categoriaDoServico(s)) === kind);

  return [
    { id: "coating", nome: "Coating", itens: doTipo("coating") },
    { id: "stage", nome: "Stages", itens: doTipo("stage") },
    { id: "servico", nome: "Serviços", itens: doTipo("servico") },
    { id: "desativado", nome: "Desativados", itens: services.filter((s) => !s.active) },
  ]
    .filter((grupo) => grupo.itens.length > 0)
    .map((grupo) => ({
      ...grupo,
      itens: [...grupo.itens].sort((a, b) =>
        a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" })
      ),
    }));
}
