"use client";

import type { StockKind } from "@/lib/products/stock";
import { cn } from "@/lib/utils/cn";
import { parseCurrencyInput } from "@/lib/utils/money";

export const NOME_DO_TIPO: Record<StockKind, string> = {
  liquido: "Líquido",
  utensilio: "Utensílio",
  patrimonio: "Patrimônio",
};

/** Opções lado a lado: com três, uma lista que abre é um toque a mais. */
export function EscolhaUnica<T extends string>({
  rotulo,
  valor,
  opcoes,
  onChange,
}: {
  rotulo: string;
  valor: T;
  opcoes: { id: T; nome: string }[];
  onChange: (valor: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <p className="label-caps">{rotulo}</p>
      <div
        role="group"
        aria-label={rotulo}
        className="flex gap-1 rounded-lg border border-border bg-background p-1"
      >
        {opcoes.map((opcao) => (
          <button
            key={opcao.id}
            type="button"
            aria-pressed={valor === opcao.id}
            onClick={() => onChange(opcao.id)}
            className={cn(
              "min-h-10 min-w-0 flex-1 rounded-md px-2 text-sm font-medium transition-colors sm:min-h-8",
              valor === opcao.id
                ? "bg-primary text-white"
                : "text-muted hover:text-foreground"
            )}
          >
            {opcao.nome}
          </button>
        ))}
      </div>
    </div>
  );
}

export function TipoDoProduto({
  valor,
  onChange,
}: {
  valor: StockKind;
  onChange: (valor: StockKind) => void;
}) {
  return (
    <EscolhaUnica
      rotulo="Tipo"
      valor={valor}
      onChange={onChange}
      opcoes={(Object.keys(NOME_DO_TIPO) as StockKind[]).map((id) => ({
        id,
        nome: NOME_DO_TIPO[id],
      }))}
    />
  );
}

/** O preço do campo, ou nulo quando está vazio ou não é um valor. */
export function lerPreco(texto: string) {
  try {
    const valor = parseCurrencyInput(texto);
    return valor > 0 ? valor : null;
  } catch {
    return null;
  }
}

/** Quantidade maior que zero, ou nulo. */
export function lerQuantidade(texto: string) {
  const valor = Number(texto.trim().replace(",", "."));
  return Number.isFinite(valor) && valor > 0 ? valor : null;
}
