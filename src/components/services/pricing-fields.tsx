"use client";

import { useMemo } from "react";
import { Plus, Trash } from "@phosphor-icons/react";
import { Dropdown } from "@/components/ui/dropdown";
import {
  calculateServiceUsageCost,
  type ProductItem,
  type ServiceProductUsage,
} from "@/lib/products/catalog";
import { custoDoServico } from "@/lib/services/catalogo";
import { cn } from "@/lib/utils/cn";
import { formatCurrency } from "@/lib/utils/format";

const ICON_WEIGHT = "light" as const;

const FIELD_CLASS =
  "w-full rounded-lg border border-border bg-input px-4 py-3 text-base text-foreground placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 sm:py-2.5 sm:text-sm";
const BOTAO_ADICIONAR =
  "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-primary transition-colors hover:bg-background sm:min-h-9";

/** A lista de produtos abre para baixo e, na última linha, ficava escondida
 *  atrás dos botões de salvar. */
function mostrarListaAberta(linha: HTMLElement) {
  window.requestAnimationFrame(() => {
    const lista = linha.querySelector('[role="listbox"]')?.parentElement;
    if (!lista) return;
    // Ela ainda está subindo quando se mede: sem a folga, cortava o fim.
    lista.style.scrollMarginBottom = "12px";
    lista.scrollIntoView({ block: "nearest" });
  });
}

function newLineId() {
  return `usage-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Líquido se mede no que sai da embalagem; o resto, em quantos serviços a
 * unidade atende — é a divisão que transforma um pano caro num custo de
 * centavos por carro.
 */
function amountUnit(product: ProductItem | undefined) {
  if (!product) return "";
  const isLiquid = product.kind
    ? product.kind === "liquido"
    : product.type === "liquid";
  return isLiquid ? "ml" : "usos";
}

/**
 * O que entra num serviço e quanto sobra do preço cobrado.
 *
 * É uma seção do formulário do serviço, não uma tela à parte: salva no mesmo
 * "Salvar" que o nome e o preço, porque é a mesma decisão. A lista mostra o
 * custo e a margem com o formulário fechado — foi a falta disso, e
 * não o lugar, que fez a primeira versão morrer em outubro.
 */
export function ServicePricingFields({
  price,
  products,
  usages,
  onChange,
}: {
  price: number;
  products: ProductItem[];
  usages: ServiceProductUsage[];
  onChange: (usages: ServiceProductUsage[]) => void;
}) {
  /**
   * Tudo entra, patrimônio incluído. Enquanto o campo multiplicava, pôr uma
   * politriz aqui cobrava o equipamento inteiro de uma lavagem; dividindo
   * pelos usos, é justamente assim que se rateia o que não se consome.
   */
  const productOptions = useMemo(
    () =>
      products.map((item) => ({
        value: item.id,
        label: item.name,
      })),
    [products]
  );

  const cost = custoDoServico(usages, products);

  function updateLine(id: string, patch: Partial<ServiceProductUsage>) {
    onChange(
      usages.map((line) => (line.id === id ? { ...line, ...patch } : line))
    );
  }

  return (
    <section>
      <h3 className="text-base font-semibold text-foreground">Custo do serviço</h3>
      {/* Só explica a conta a quem ainda não montou nenhuma. */}
      {usages.length === 0 && (
        <p className="mt-0.5 text-sm text-muted">
          Some o que este serviço gasta para ver quanto sobra. Líquido entra em ml;
          o resto, por quantos serviços a unidade atende.
        </p>
      )}
      {usages.length > 0 && (
        <ul className="mt-2 divide-y divide-border/60">
          {usages.map((line) => {
            const product = line.productId
              ? products.find((item) => item.id === line.productId)
              : undefined;
            const lineCost = calculateServiceUsageCost(line, products);

            return (
              <li
                key={line.id}
                onClick={(event) => mostrarListaAberta(event.currentTarget)}
                className="grid grid-cols-[minmax(0,1fr)_minmax(5rem,auto)_2.75rem] items-center gap-2 py-2 sm:grid-cols-[minmax(0,1fr)_7.5rem_5.5rem_2.25rem]"
              >
                {line.productId !== null ? (
                  <>
                    <Dropdown
                      id={`produto-${line.id}`}
                      className="col-span-3 sm:col-span-1"
                      value={line.productId}
                      options={productOptions}
                      placeholder="Selecione o produto"
                      searchPlaceholder="Buscar produto..."
                      onChange={(productId) => updateLine(line.id, { productId })}
                    />
                    <div className="relative">
                      <input
                        aria-label="Quantidade usada"
                        inputMode="decimal"
                        className={cn(FIELD_CLASS, "pl-3 pr-12")}
                        placeholder="0"
                        value={line.amount}
                        onChange={(event) =>
                          updateLine(line.id, { amount: event.target.value })
                        }
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted">
                        {amountUnit(product)}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <input
                      aria-label="Item"
                      className={cn(FIELD_CLASS, "col-span-3 sm:col-span-1")}
                      placeholder="Ex.: cera de carnaúba"
                      value={line.label ?? ""}
                      onChange={(event) =>
                        updateLine(line.id, { label: event.target.value })
                      }
                    />
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">
                        R$
                      </span>
                      <input
                        aria-label="Custo do item"
                        inputMode="decimal"
                        className={cn(FIELD_CLASS, "pl-9 pr-3")}
                        placeholder="0,00"
                        value={line.cost ?? ""}
                        onChange={(event) =>
                          updateLine(line.id, { cost: event.target.value })
                        }
                      />
                    </div>
                  </>
                )}
                <span className="text-right text-sm font-medium tabular-nums text-foreground">
                  {lineCost > 0 ? formatCurrency(lineCost) : "—"}
                </span>
                <button
                  type="button"
                  onClick={() => onChange(usages.filter((item) => item.id !== line.id))}
                  className="flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger/10 hover:text-danger sm:h-9 sm:w-9"
                  aria-label="Tirar item"
                  title="Tirar item"
                >
                  <Trash size={16} weight={ICON_WEIGHT} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="-ml-2 mt-1 flex flex-wrap gap-x-2">
        <button
          type="button"
          onClick={() =>
            onChange([...usages, { id: newLineId(), productId: "", amount: "" }])
          }
          className={BOTAO_ADICIONAR}
        >
          <Plus size={14} weight={ICON_WEIGHT} aria-hidden />
          Produto do estoque
        </button>
        <button
          type="button"
          onClick={() =>
            onChange([
              ...usages,
              { id: newLineId(), productId: null, amount: "", label: "", cost: "" },
            ])
          }
          className={BOTAO_ADICIONAR}
        >
          <Plus size={14} weight={ICON_WEIGHT} aria-hidden />
          Item avulso
        </button>
      </div>

      {cost > 0 && (
        <p className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-lg bg-background px-3 py-2.5 text-sm tabular-nums">
          <span className="text-muted">
            {formatCurrency(price)} menos {formatCurrency(cost)} de custo
          </span>
          <span className="font-semibold text-foreground">
            Margem{" "}
            <span className={price - cost < 0 ? "text-danger" : undefined}>
              {formatCurrency(price - cost)}
            </span>
          </span>
        </p>
      )}
    </section>
  );
}
