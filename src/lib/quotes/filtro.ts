import type { QuoteStatus } from "@/lib/quotes/types";

/** A situação escolhida no topo da tabela de orçamentos. */
export type FiltroDeOrcamentos = "todos" | QuoteStatus;

/** Na ordem em que pedem atenção: o pendente ainda espera resposta. */
const SITUACOES: { value: QuoteStatus; label: string }[] = [
  { value: "pendente", label: "Pendentes" },
  { value: "aprovado", label: "Aprovados" },
  { value: "convertido", label: "Convertidos" },
  { value: "expirado", label: "Expirados" },
];

export interface OpcaoDeFiltro {
  value: FiltroDeOrcamentos;
  label: string;
  quantos: number;
}

/**
 * Os botões do filtro. A quantidade conta só o que a busca achou, para dizer em
 * qual situação está o que se procura; mas o botão existe enquanto houver
 * orçamento assim, senão eles sumiriam e voltariam a cada letra digitada.
 *
 * Com todos na mesma situação não há o que filtrar, e a lista vem vazia.
 */
export function opcoesDeFiltro(
  todos: readonly { status: QuoteStatus }[],
  achados: readonly { status: QuoteStatus }[],
  escolhido: FiltroDeOrcamentos
): OpcaoDeFiltro[] {
  const existe = new Set<FiltroDeOrcamentos>(todos.map((item) => item.status));
  // O escolhido fica mesmo zerado: mudar a situação do último da lista não pode
  // tirar da tela o botão que diz o que está sendo mostrado.
  if (escolhido !== "todos") existe.add(escolhido);
  if (existe.size < 2) return [];

  return [
    { value: "todos", label: "Todos", quantos: achados.length },
    ...SITUACOES.filter(({ value }) => existe.has(value)).map((situacao) => ({
      ...situacao,
      quantos: achados.filter((item) => item.status === situacao.value).length,
    })),
  ];
}

export function filtrarPorSituacao<T extends { status: QuoteStatus }>(
  orcamentos: readonly T[],
  filtro: FiltroDeOrcamentos
): T[] {
  return orcamentos.filter(
    (orcamento) => filtro === "todos" || orcamento.status === filtro
  );
}

/** O que dizer quando a lista filtrada não tem nada. */
export function textoDeListaVazia(filtro: FiltroDeOrcamentos, busca: string) {
  const situacao = SITUACOES.find((item) => item.value === filtro)?.label;
  const termo = busca.trim();
  if (termo) {
    return `Nada encontrado para “${termo}”${situacao ? ` em ${situacao}` : ""}.`;
  }
  return situacao
    ? `Nenhum orçamento em ${situacao}.`
    : "Nenhum orçamento para mostrar.";
}
