/** As ordens da lista de clientes, na sequência em que o botão alterna. */
export const ORDENS_DE_CLIENTES = [
  { id: "nome", nome: "Nome" },
  { id: "servico", nome: "Último serviço" },
  { id: "desde", nome: "Cliente desde" },
] as const;

export type OrdemDeClientes = (typeof ORDENS_DE_CLIENTES)[number]["id"];

export function proximaOrdem(atual: OrdemDeClientes): OrdemDeClientes {
  const posicao = ORDENS_DE_CLIENTES.findIndex((ordem) => ordem.id === atual);
  return ORDENS_DE_CLIENTES[(posicao + 1) % ORDENS_DE_CLIENTES.length].id;
}

/**
 * Nome vai de A a Z; as datas, da mais nova para a mais antiga, com quem não
 * tem data no fim. Empate cai no nome, para a lista não embaralhar sozinha.
 */
export function ordenarClientes<T extends { id: string; name: string; created_at: string }>(
  clientes: readonly T[],
  ordem: OrdemDeClientes,
  ultimoServico: ReadonlyMap<string, string>
): T[] {
  const porNome = (a: T, b: T) =>
    a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
  if (ordem === "nome") return [...clientes].sort(porNome);

  const data = (cliente: T) =>
    ordem === "servico"
      ? (ultimoServico.get(cliente.id) ?? "")
      : cliente.created_at;
  return [...clientes].sort(
    (a, b) => data(b).localeCompare(data(a)) || porNome(a, b)
  );
}
