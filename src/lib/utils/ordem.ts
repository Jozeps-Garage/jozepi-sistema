/** Uma ordem de lista e o nome que aparece no botão que alterna entre elas. */
export interface OrdemDeLista<Id extends string> {
  id: Id;
  nome: string;
}

/** A seguinte na lista; depois da última, volta à primeira. */
export function proximaOrdem<Id extends string>(
  ordens: readonly OrdemDeLista<Id>[],
  atual: Id
): Id {
  const posicao = ordens.findIndex((ordem) => ordem.id === atual);
  return ordens[(posicao + 1) % ordens.length].id;
}
