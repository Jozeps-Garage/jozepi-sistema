"use client";

import { ArrowsDownUp } from "@phosphor-icons/react";
import { cn } from "@/lib/utils/cn";
import { proximaOrdem, type OrdemDeLista } from "@/lib/utils/ordem";

/**
 * O botão ao lado da busca que troca a ordem da lista: cada toque passa para a
 * próxima.
 *
 * `className` dá a largura, que é fixa: trocando o nome da ordem, o botão não
 * anda de baixo do dedo de quem está apertando de novo.
 */
export function BotaoDeOrdem<Id extends string>({
  ordens,
  ordem,
  onChange,
  className,
}: {
  ordens: readonly OrdemDeLista<Id>[];
  ordem: Id;
  onChange: (ordem: Id) => void;
  className: string;
}) {
  const nome = ordens.find((item) => item.id === ordem)?.nome;

  return (
    <button
      type="button"
      onClick={() => onChange(proximaOrdem(ordens, ordem))}
      title="Trocar a ordem da lista"
      aria-label={`Ordem da lista: ${nome}. Trocar`}
      className={cn(
        "flex h-11 shrink-0 items-center gap-2 rounded-lg border border-border/80 bg-card px-3 text-sm font-medium text-foreground transition-colors hover:border-primary/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:h-10",
        className
      )}
    >
      <ArrowsDownUp
        size={16}
        weight="light"
        className="shrink-0 text-muted"
        aria-hidden
      />
      {nome}
    </button>
  );
}
