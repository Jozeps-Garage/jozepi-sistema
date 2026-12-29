import { cn } from "@/lib/utils/cn";

export type Metric = {
  label: string;
  value: string;
  hint?: React.ReactNode;
  /** Vermelho só para número que pede atenção; o resto fica neutro. */
  danger?: boolean;
  /** Explicação de onde o número vem, para quem para o mouse em cima. */
  title?: string;
  onClick?: () => void;
};

/**
 * Vários números num cartão só. Um cartão por número gastava a tela inteira do
 * celular antes de aparecer qualquer lançamento.
 *
 * No celular há duas formas: `grade`, dois por linha, e `linhas`, nome de um
 * lado e valor do outro. No computador ficam sempre lado a lado.
 */
export function MetricStrip({
  metrics,
  celular = "grade",
}: {
  metrics: Metric[];
  celular?: "grade" | "linhas";
}) {
  const linhas = celular === "linhas";
  return (
    <div className="overflow-hidden rounded-[0.875rem] border border-border/65 bg-border shadow-card">
      {/* As divisórias são o fundo aparecendo no vão de 1px: assim valem para
          qualquer número de colunas, sem escolher de que lado vai a borda. */}
      <div
        className={cn(
          "grid gap-px sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none",
          linhas ? "grid-cols-1" : "grid-cols-2"
        )}
      >
        {metrics.map((metric) => {
          const conteudo = (
            <>
              <span className="block text-xs text-muted sm:text-sm">
                {metric.label}
              </span>
              <span className={cn("block min-w-0", linhas && "text-right sm:text-left")}>
                <span
                  className={cn(
                    "mt-0.5 block whitespace-nowrap text-lg font-semibold tabular-nums tracking-tight lg:text-2xl",
                    metric.danger ? "text-danger" : "text-foreground"
                  )}
                >
                  {metric.value}
                </span>
                {metric.hint && (
                  <span className="mt-0.5 block text-xs text-muted">{metric.hint}</span>
                )}
              </span>
            </>
          );
          const className = cn(
            "min-w-0 bg-card px-4 py-3 text-left sm:px-5 sm:py-4",
            linhas && "flex items-center justify-between gap-4 sm:block"
          );

          return metric.onClick ? (
            <button
              key={metric.label}
              type="button"
              title={metric.title}
              onClick={metric.onClick}
              className={cn(
                className,
                "transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
              )}
            >
              {conteudo}
            </button>
          ) : (
            <div key={metric.label} title={metric.title} className={className}>
              {conteudo}
            </div>
          );
        })}
      </div>
    </div>
  );
}
