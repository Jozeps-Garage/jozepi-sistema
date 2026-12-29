"use client";

import { MagnifyingGlass, X } from "@phosphor-icons/react";

/** Busca de lista. No celular a letra é de 16px: com menos, o iPhone dá zoom
 *  na página ao tocar no campo. */
export function CampoDeBusca({
  valor,
  onChange,
  placeholder,
  rotulo,
  achados,
  total,
  aoLado,
}: {
  valor: string;
  onChange: (valor: string) => void;
  placeholder: string;
  rotulo: string;
  achados: number;
  total: number;
  /** Botão que fica colado na busca, como o de trocar a ordem. */
  aoLado?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <div
        className={`relative sm:w-96 sm:flex-none ${aoLado ? "min-w-0 flex-1" : "w-full"}`}
      >
        <MagnifyingGlass
          size={16}
          weight="light"
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          aria-hidden
        />
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          value={valor}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onChange("");
            // No celular, "buscar" fecha o teclado e mostra a lista.
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          placeholder={placeholder}
          aria-label={rotulo}
          className="h-11 w-full rounded-lg border border-border/80 bg-card pl-9 pr-11 text-base text-foreground placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 sm:h-10 sm:text-sm"
        />
        {valor && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-lg text-muted transition-colors hover:text-foreground"
            aria-label="Limpar busca"
          >
            <X size={14} weight="light" aria-hidden />
          </button>
        )}
      </div>
      {aoLado}
      <p
        aria-live="polite"
        className="basis-full text-xs text-muted empty:hidden sm:basis-auto"
      >
        {valor.trim() ? `${achados} de ${total}` : ""}
      </p>
    </div>
  );
}
