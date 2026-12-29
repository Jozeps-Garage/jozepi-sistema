import { cn } from "@/lib/utils/cn";

/** Botões colados em que só um vale por vez. */
export function Alternador<T extends string>({
  rotulo,
  opcoes,
  valor,
  onChange,
  className,
}: {
  rotulo: string;
  opcoes: readonly { value: T; label: string }[];
  valor: T;
  onChange: (valor: T) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={rotulo}
      className={cn(
        "flex shrink-0 gap-0.5 rounded-lg border border-border/80 bg-card p-0.5",
        className
      )}
    >
      {opcoes.map((opcao) => (
        <button
          key={opcao.value}
          type="button"
          onClick={() => onChange(opcao.value)}
          aria-pressed={valor === opcao.value}
          className={cn(
            "min-h-10 flex-1 whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors sm:min-h-8",
            valor === opcao.value
              ? "bg-primary text-white"
              : "text-muted hover:bg-background hover:text-foreground"
          )}
        >
          {opcao.label}
        </button>
      ))}
    </div>
  );
}
