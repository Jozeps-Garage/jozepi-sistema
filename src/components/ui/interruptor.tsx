import { cn } from "@/lib/utils/cn";

/** Liga e desliga na hora, sem botão de salvar. */
export function Interruptor({
  ligado,
  rotulo,
  onChange,
}: {
  ligado: boolean;
  /** O que ele liga: lido em voz alta, não aparece na tela. */
  rotulo: string;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      aria-label={rotulo}
      onClick={onChange}
      className="flex h-11 w-12 shrink-0 items-center justify-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
    >
      <span
        className={cn(
          "flex h-6 w-10 items-center rounded-full p-0.5 transition-colors",
          ligado ? "bg-primary" : "bg-muted/35"
        )}
      >
        <span
          className={cn(
            "h-5 w-5 rounded-full bg-white shadow-card transition-transform",
            ligado && "translate-x-4"
          )}
        />
      </span>
    </button>
  );
}
