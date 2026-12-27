"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MagnifyingGlass, Trash } from "@phosphor-icons/react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dropdown } from "@/components/ui/dropdown";
import { StockKindIcon } from "@/components/products/stock-kind-icon";
import { formatCurrency, formatDate } from "@/lib/utils/format";
import {
  STOCK_KIND_OPTIONS,
  buildWriteOffs,
  formatDuration,
  type StockWriteOff,
} from "@/lib/products/stock";
import {
  deleteMovement,
  loadAllMovements,
  type MovementWithProduct,
} from "@/lib/products/stock-repo";

const KIND_FILTERS = [
  { value: "all", label: "Tudo" },
  ...STOCK_KIND_OPTIONS.map((option) => ({
    value: option.value as string,
    label: option.label,
  })),
];

/**
 * Quanto custou o que saiu.
 *
 * O preço da compra que abasteceu aquele saldo é o número certo. Quando não
 * há compra atrás da baixa — saldo que veio de conferência, ou de antes de
 * existir histórico — vale mais mostrar o custo do cadastro avisando que é
 * aproximação do que deixar a coluna muda.
 */
function valueOf(row: StockWriteOff<MovementWithProduct>) {
  const quantity = row.movement.quantity;
  if (row.unitCost !== null) {
    return { amount: row.unitCost * quantity, estimated: false };
  }
  const fallback = row.movement.productUnitCost;
  if (fallback > 0) return { amount: fallback * quantity, estimated: true };
  return null;
}

/** Motivo que só repete o que a linha já diz vira ruído: "Acabou · acabou". */
function extraNote(row: StockWriteOff<MovementWithProduct>) {
  const note = row.movement.notes?.trim();
  if (!note) return "";
  if (row.emptied && /^acabou\.?$/i.test(note)) return "";
  return ` · ${note}`;
}

/**
 * Quanto tempo o produto durou — a pergunta que a aba existe para responder.
 *
 * Vinha junto com o "Acabou", na mesma linha cinza de 12px, enquanto o "−1"
 * (igual em quase toda linha) levava vermelho e negrito. A ordem de leitura
 * estava invertida: o que menos informava era o que mais aparecia.
 */
function duracao(row: StockWriteOff<MovementWithProduct>) {
  if (!row.emptied) return null;
  if (row.days === null) return null;
  if (row.days === 0) return "Durou menos de um dia";
  return `Durou ${formatDuration(row.days)}`;
}

/** O que a baixa fez com o saldo. */
function statusLine(row: StockWriteOff<MovementWithProduct>) {
  if (!row.emptied) {
    const resto = row.movement.balanceAfter;
    return `Sobrou ${resto} ${resto === 1 ? "unidade" : "unidades"}`;
  }
  return "Acabou";
}

/**
 * As duas datas em texto, sem cor e sem seta solta.
 *
 * Eram ↓ verde e ↑ vermelha, sem legenda nenhuma: dava para ler a tela
 * inteira sem descobrir qual era a entrada. Vermelho ainda sugeria problema
 * numa data que não tem nada de errado.
 */
function periodoEmTexto(row: StockWriteOff<MovementWithProduct>) {
  const saiu = formatDate(row.movement.occurredOn);
  return row.inStockSince
    ? `Entrou ${formatDate(row.inStockSince)} · saiu ${saiu}`
    : `Saiu ${saiu}`;
}

/** O valor formatado, ou null quando não há como saber. */
function valorEmTexto(row: StockWriteOff<MovementWithProduct>) {
  const saiu = valueOf(row);
  if (saiu === null) return null;
  return `${saiu.estimated ? "≈ " : ""}${formatCurrency(saiu.amount)}`;
}

const TITULO_APROXIMADO =
  "Aproximado pelo custo do cadastro: esta saída não tem compra com valor registrado.";

/** Linhas do cabeçalho e dos dados usam o mesmo desenho de colunas. */
const GRADE_HISTORICO = "minmax(0,1fr) 15.5rem 7rem 2rem";

/**
 * O que já saiu do estoque.
 *
 * Só baixa: entrada e revisão enchiam a lista de linhas que não respondiam
 * nada — a compra você já vê na despesa, e a conferência é rotina. A pergunta
 * que esta aba existe para responder é quanto tempo um produto durou, então
 * cada baixa vem ao lado de desde quando aquele saldo estava ali e do que se
 * pagou por ele — gravado no movimento da compra, não no preço de hoje.
 */
export function StockHistoryTab({
  supabase,
  workshopId,
}: {
  supabase: SupabaseClient;
  workshopId: string | null;
}) {
  const [movements, setMovements] = useState<MovementWithProduct[]>([]);
  const [kindFilter, setKindFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<MovementWithProduct | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!workshopId) {
      await Promise.resolve();
      setLoading(false);
      return;
    }
    try {
      setMovements(await loadAllMovements(supabase, workshopId));
      setLoading(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      setError(
        message.includes("unit_cost") || message.includes("stock_movements")
          ? "O histórico ainda não foi instalado no banco. Aplique as migrations 047 e 049 no Supabase."
          : message || "Não foi possível ler o histórico."
      );
      setLoading(false);
    }
  }, [supabase, workshopId]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  // A baixa precisa da história inteira do produto para saber desde quando
  // havia saldo, então os movimentos são separados por produto antes de virar
  // linha — e só então reordenados, do mais recente para o mais antigo.
  const writeOffs = useMemo(() => {
    const byProduct = new Map<string, MovementWithProduct[]>();
    movements.forEach((movement) => {
      const list = byProduct.get(movement.productId);
      if (list) list.push(movement);
      else byProduct.set(movement.productId, [movement]);
    });

    const rows: StockWriteOff<MovementWithProduct>[] = [];
    byProduct.forEach((list) => {
      const ascending = [...list].sort((a, b) =>
        a.occurredOn === b.occurredOn
          ? a.createdAt.localeCompare(b.createdAt)
          : a.occurredOn.localeCompare(b.occurredOn)
      );
      rows.push(...buildWriteOffs(ascending));
    });

    return rows.sort((a, b) =>
      a.movement.occurredOn === b.movement.occurredOn
        ? b.movement.createdAt.localeCompare(a.movement.createdAt)
        : b.movement.occurredOn.localeCompare(a.movement.occurredOn)
    );
  }, [movements]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return writeOffs.filter((row) => {
      if (kindFilter !== "all" && row.movement.productKind !== kindFilter) {
        return false;
      }
      if (!term) return true;
      return row.movement.productName.toLowerCase().includes(term);
    });
  }, [writeOffs, kindFilter, search]);

  const totalSaiu = visible.reduce(
    (total, row) => total + (valueOf(row)?.amount ?? 0),
    0
  );
  // Um total com estimativa dentro não pode se passar por exato.
  const totalEstimado = visible.some((row) => valueOf(row)?.estimated);

  async function handleDelete() {
    if (deleting || !workshopId || !confirming) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteMovement(supabase, workshopId, confirming.id);
      // Some da lista sem recarregar a aba inteira.
      setMovements((prev) => prev.filter((row) => row.id !== confirming.id));
      setConfirming(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível excluir o registro."
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="product-tab-panel-enter space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Dropdown
            label=""
            value={kindFilter}
            options={KIND_FILTERS}
            onChange={setKindFilter}
            compact
            className="w-40"
          />
          <div className="relative min-w-0 flex-1 lg:w-64 lg:flex-none">
            <MagnifyingGlass
              size={15}
              weight="light"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar produto…"
              aria-label="Buscar no histórico"
              className="h-10 w-full rounded-lg border border-border/80 bg-card pl-9 pr-3 text-sm text-foreground placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>
        </div>

        {totalSaiu > 0 && (
          <p className="text-sm text-muted">
            Saiu no período listado:{" "}
            <strong className="text-foreground">
              {totalEstimado ? "≈ " : ""}
              {formatCurrency(totalSaiu)}
            </strong>
          </p>
        )}
      </div>

      {error && (
        <p className="rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="overflow-hidden rounded-lg border border-border bg-card shadow-card">
        {loading ? (
          <p className="px-4 py-10 text-center text-sm text-muted">
            Lendo o histórico…
          </p>
        ) : visible.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted">
            {writeOffs.length === 0
              ? "Nenhuma baixa ainda. Quando um produto acabar ou um utensílio for descartado, a baixa aparece aqui com desde quando ele estava em estoque."
              : "Nenhuma baixa com esse filtro."}
          </p>
        ) : (
          <>
            {/* Tabela (md+): o cabeçalho é o que faltava — sem ele, as duas
                datas e o número de unidades ficavam sem nome na tela. */}
            <div className="hidden md:block">
              <div
                className="grid items-center gap-4 border-b border-border bg-background/60 px-4 py-3"
                style={{ gridTemplateColumns: GRADE_HISTORICO }}
              >
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Produto
                </span>
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Entrou e saiu
                </span>
                <span className="text-right text-xs font-semibold uppercase tracking-wide text-muted">
                  Valor
                </span>
                <span className="sr-only">Ações</span>
              </div>

              {visible.map((row) => {
                const { movement } = row;
                const valor = valorEmTexto(row);
                const quantos = movement.quantity;

                return (
                  <div
                    key={movement.id}
                    className="grid items-center gap-4 border-b border-border/70 px-4 py-3 transition-colors last:border-b-0 hover:bg-background/70"
                    style={{ gridTemplateColumns: GRADE_HISTORICO }}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <StockKindIcon kind={movement.productKind} size={32} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">
                          {movement.productName}
                        </p>
                        <p className="text-xs text-muted">
                          {duracao(row) ?? statusLine(row)}
                          {extraNote(row)}
                          {/* O número só aparece quando diz alguma coisa:
                              "−1" em toda linha era ruído com destaque. */}
                          {quantos !== 1 ? ` · ${quantos} unidades` : ""}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs tabular-nums text-muted">
                      {periodoEmTexto(row)}
                    </p>

                    <p
                      className="text-right text-sm font-semibold tabular-nums text-foreground"
                      title={valueOf(row)?.estimated ? TITULO_APROXIMADO : undefined}
                    >
                      {valor ?? "—"}
                    </p>

                    <button
                      type="button"
                      onClick={() => setConfirming(movement)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                      aria-label={`Excluir a baixa de ${movement.productName}`}
                      title="Excluir este registro"
                    >
                      <Trash size={15} weight="light" aria-hidden />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Celular: o nome vinha cortado em seis letras — dois produtos
                diferentes apareciam os dois como "Pretin…". Aqui ele ocupa a
                linha inteira e pode quebrar. */}
            <ul className="divide-y divide-border md:hidden">
              {visible.map((row) => {
                const { movement } = row;
                const valor = valorEmTexto(row);
                const quantos = movement.quantity;

                return (
                  <li key={movement.id} className="flex items-start gap-3 px-4 py-3">
                    <StockKindIcon kind={movement.productKind} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground">
                        {movement.productName}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {duracao(row) ?? statusLine(row)}
                        {extraNote(row)}
                        {quantos !== 1 ? ` · ${quantos} unidades` : ""}
                      </p>
                      <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-xs tabular-nums text-muted">
                        <span>{periodoEmTexto(row)}</span>
                        {valor && (
                          <span
                            className="text-sm font-semibold text-foreground"
                            title={
                              valueOf(row)?.estimated ? TITULO_APROXIMADO : undefined
                            }
                          >
                            {valor}
                          </span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirming(movement)}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                      aria-label={`Excluir a baixa de ${movement.productName}`}
                      title="Excluir este registro"
                    >
                      <Trash size={16} weight="light" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirming !== null}
        title="Excluir registro do histórico"
        description={
          confirming
            ? `Apaga do histórico a baixa de ${confirming.quantity} ${
                confirming.quantity === 1 ? "unidade" : "unidades"
              } de "${confirming.productName}". O saldo em estoque não muda — para corrigi-lo, use "Conferir estoque" na aba Produtos.`
            : ""
        }
        confirmLabel="Excluir registro"
        loading={deleting}
        onCancel={() => {
          if (!deleting) setConfirming(null);
        }}
        onConfirm={() => void handleDelete()}
      />
    </section>
  );
}
