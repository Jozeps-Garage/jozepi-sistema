"use client";

/**
 * Se vale dar foco sozinho a um campo quando um diálogo abre.
 *
 * No computador é cômodo: o diálogo abre e já dá para digitar. No celular é o
 * contrário — o foco levanta o teclado, que come metade da tela, empurra a
 * lista para cima e obriga a rolar e dar zoom só para chegar nos itens. Quem
 * abre o catálogo de serviços quase sempre quer **escolher da lista**, não
 * buscar; a busca é o caso raro, e para esse basta tocar no campo.
 *
 * `pointer: fine` separa os dois mundos: mouse e trackpad são finos, o dedo é
 * grosso. Vale mais que olhar a largura da tela, porque descreve o que importa
 * aqui — ter ou não um teclado de verdade.
 */
export function devePuxarFocoSozinho() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(pointer: fine)").matches;
}
