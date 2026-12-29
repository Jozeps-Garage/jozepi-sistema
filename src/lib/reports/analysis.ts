import type { ReportTransactionRow } from "./types";

/** Um serviço somado no período: quantos saíram e quanto renderam. */
export interface ServiceTally {
  name: string;
  /** Soma das quantidades, não das OS: duas lavagens numa OS contam duas. */
  quantidade: number;
  /** O que entrou de verdade: o desconto da OS é repartido entre os serviços. */
  receita: number;
}

export interface ClientTally {
  clientId: string | null;
  name: string;
  receita: number;
  /** Quantas receitas finalizadas: é o número de vezes que o carro passou. */
  atendimentos: number;
}

export interface ReportsAnalysis {
  servicos: ServiceTally[];
  clientes: ClientTally[];
  receitaTotal: number;
  /**
   * Quanto da receita não está aberto em serviços.
   *
   * Receita lançada à mão, ou OS sem serviço com preço, não aparece na conta
   * por serviço. Sem este número, as duas listas não fecham entre si e dá para
   * concluir errado que faltou serviço.
   */
  receitaSemServico: number;
}

/** Mesma grafia com caixa diferente é o mesmo serviço. */
function chave(nome: string) {
  return nome.trim().toLowerCase();
}

export function analyzeReports(rows: ReportTransactionRow[]): ReportsAnalysis {
  const receitas = rows.filter((row) => row.type === "receita");

  const porServico = new Map<string, ServiceTally>();
  const porCliente = new Map<string, ClientTally>();
  let receitaTotal = 0;
  let receitaSemServico = 0;

  for (const row of receitas) {
    receitaTotal += row.amount;

    // Numa OS de 730 fechada por 650, cada serviço leva a sua parte dos 650.
    // Somando o preço cheio, os serviços rendiam mais do que entrou.
    const precoCheio = row.items.reduce((t, item) => t + item.subtotal, 0);
    const parte = precoCheio > 0 ? row.amount / precoCheio : 0;
    if (precoCheio <= 0) receitaSemServico += row.amount;

    for (const item of row.items) {
      const nome = item.name.trim();
      const k = chave(nome);
      const atual = porServico.get(k);
      if (atual) {
        atual.quantidade += item.quantity;
        atual.receita += item.subtotal * parte;
      } else {
        porServico.set(k, {
          name: nome,
          quantidade: item.quantity,
          receita: item.subtotal * parte,
        });
      }
    }

    // Sem id (receita avulsa), o nome é o que resta para agrupar.
    const kCliente = row.clientId ?? `nome:${chave(row.clientName)}`;
    const cliente = porCliente.get(kCliente);
    if (cliente) {
      cliente.receita += row.amount;
      cliente.atendimentos += 1;
    } else {
      porCliente.set(kCliente, {
        clientId: row.clientId,
        name: row.clientName.trim() || "Sem cliente",
        receita: row.amount,
        atendimentos: 1,
      });
    }
  }

  // Empate no dinheiro cai para o nome, para a ordem não dançar a cada carga.
  const porReceita = <T extends { receita: number; name: string }>(a: T, b: T) =>
    b.receita - a.receita || a.name.localeCompare(b.name, "pt-BR");

  return {
    servicos: [...porServico.values()].sort(porReceita),
    clientes: [...porCliente.values()].sort(porReceita),
    receitaTotal,
    receitaSemServico,
  };
}

/** A mesma lista por quantidade, para "quantos de cada eu fiz". */
export function porQuantidade(servicos: ServiceTally[]): ServiceTally[] {
  return [...servicos].sort(
    (a, b) => b.quantidade - a.quantidade || a.name.localeCompare(b.name, "pt-BR")
  );
}

/** Os clientes por número de visitas: quem mais aparece, não quem mais gasta. */
export function porAtendimentos(clientes: ClientTally[]): ClientTally[] {
  return [...clientes].sort(
    (a, b) =>
      b.atendimentos - a.atendimentos || a.name.localeCompare(b.name, "pt-BR")
  );
}
