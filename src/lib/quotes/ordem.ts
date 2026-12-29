import type { Quote } from "@/lib/quotes/types";

/** As ordens da tabela de orçamentos, na sequência em que o botão alterna. */
export const ORDENS_DE_ORCAMENTOS = [
  { id: "data", nome: "Data" },
  { id: "valor", nome: "Valor" },
  { id: "pendentes", nome: "Pendentes" },
] as const;

export type OrdemDeOrcamentos = (typeof ORDENS_DE_ORCAMENTOS)[number]["id"];

/**
 * Data, do mais novo para o mais antigo; valor, do maior para o menor;
 * pendentes, os que ainda esperam resposta em cima e o resto embaixo. Nenhuma
 * esconde orçamento, e o empate vai para o mais novo.
 */
export function ordenarOrcamentos<
  T extends Pick<Quote, "status" | "total_amount" | "created_at">,
>(orcamentos: readonly T[], ordem: OrdemDeOrcamentos): T[] {
  const maisNovo = (a: T, b: T) => b.created_at.localeCompare(a.created_at);
  const espera = (item: T) => (item.status === "pendente" ? 0 : 1);

  return [...orcamentos].sort((a, b) => {
    if (ordem === "valor") {
      return b.total_amount - a.total_amount || maisNovo(a, b);
    }
    if (ordem === "pendentes") return espera(a) - espera(b) || maisNovo(a, b);
    return maisNovo(a, b);
  });
}
