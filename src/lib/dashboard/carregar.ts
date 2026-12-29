import type { SupabaseClient } from "@supabase/supabase-js";
import { loadOpenNotes } from "@/lib/dashboard/notes";
import {
  caixaPorMes,
  ultimosMeses,
  type LancamentoDoCaixa,
} from "@/lib/dashboard/regras";
import type {
  AppointmentRow,
  DashboardPainel,
  PendingExpenseRow,
  UnpaidOrderRow,
} from "@/lib/dashboard/types";
import { DEFAULT_ACCOUNT_NAME } from "@/lib/finance/types";
import {
  addDaysToDateKey,
  dateKeyInTimeZone,
  getZonedDateTime,
  monthRangeKeys,
} from "@/lib/timezone";

const ABERTAS = ["aberta", "em_andamento"];

type Resposta = { error: { message: string } | null };

/**
 * `null` é "não consegui ler", e a tela diz isso. Zero só quando é zero mesmo:
 * com a internet falhando, "R$ 0,00" e "Nada a pagar" passavam por verdade.
 */
async function ler<T>(
  oque: string,
  consulta: PromiseLike<Resposta & { data: unknown }>
): Promise<T | null> {
  try {
    const { data, error } = await consulta;
    if (!error) return data as T;
    console.error(`início: falha ao ler ${oque}`, error);
  } catch (falha) {
    console.error(`início: falha ao ler ${oque}`, falha);
  }
  return null;
}

async function contar(
  oque: string,
  consulta: PromiseLike<Resposta & { count: number | null }>
): Promise<number | null> {
  try {
    const { count, error } = await consulta;
    if (!error) return count;
    console.error(`início: falha ao contar ${oque}`, error);
  } catch (falha) {
    console.error(`início: falha ao contar ${oque}`, falha);
  }
  return null;
}

const NADA_LIDO: DashboardPainel = {
  caixa: null,
  open_orders: null,
  completed_orders_month: null,
  total_clients: null,
  weekAppointments: null,
  unpaidOrders: null,
  pendingExpenses: null,
  todos: {
    unassignedTransactions: null,
    pendingQuotes: null,
    preRegisteredClients: null,
    vehiclesWithoutPlate: null,
  },
  notes: null,
};

/**
 * Tudo o que o Início mostra, pedido de uma vez. Nenhuma destas leituras
 * depende da outra, e em fila eram mais de dez idas ao banco antes de a
 * primeira tela do dia aparecer.
 */
export async function carregarPainel(
  supabase: SupabaseClient,
  workshopId: string | null,
  agora: Date,
  timeZone: string
): Promise<DashboardPainel> {
  if (!workshopId) return NADA_LIDO;

  const hoje = dateKeyInTimeZone(agora, timeZone);
  const { start: inicioDoMes, end: fimDoMes } = monthRangeKeys(agora, timeZone);
  const { year, month } = getZonedDateTime(agora, timeZone);
  const meses = ultimosMeses(year, month, 6);

  const [
    lancamentos,
    abertos,
    concluidos,
    clientes,
    agenda,
    aReceber,
    aPagar,
    semConta,
    orcamentos,
    preCadastros,
    semPlaca,
    notas,
  ] = await Promise.all([
    // Só os seis meses do gráfico: a lista inteira cresce para sempre, e o
    // banco corta em mil linhas sem avisar.
    ler<LancamentoDoCaixa[]>(
      "o caixa",
      supabase
        .from("financial_transactions")
        .select("type, amount, transaction_date, effective_date")
        .eq("workshop_id", workshopId)
        .or("payment_status.is.null,payment_status.eq.pago")
        .or(
          `effective_date.gte.${meses[0]}-01,and(effective_date.is.null,transaction_date.gte.${meses[0]}-01)`
        )
    ),
    contar(
      "os serviços em aberto",
      supabase
        .from("service_orders")
        .select("id", { count: "exact", head: true })
        .eq("workshop_id", workshopId)
        .in("status", ABERTAS)
    ),
    contar(
      "os serviços do mês",
      supabase
        .from("service_orders")
        .select("id", { count: "exact", head: true })
        .eq("workshop_id", workshopId)
        .eq("status", "finalizada")
        .gte("scheduled_date", inicioDoMes)
        .lte("scheduled_date", fimDoMes)
    ),
    contar(
      "os clientes",
      supabase
        .from("clients")
        .select("id", { count: "exact", head: true })
        .eq("workshop_id", workshopId)
    ),
    ler<AppointmentRow[]>(
      "a agenda",
      supabase
        .from("service_orders")
        .select(
          "id, scheduled_date, scheduled_end_date, scheduled_start, scheduled_end, status, clients(name, phone), service_order_items(services(name))"
        )
        .eq("workshop_id", workshopId)
        .lte("scheduled_date", addDaysToDateKey(hoje, 6))
        // Pela saída, e não pela chegada: o carro que chegou ontem e só sai
        // amanhã está na loja hoje.
        .or(
          `scheduled_end_date.gte.${hoje},and(scheduled_end_date.is.null,scheduled_date.gte.${hoje})`
        )
        .in("status", ABERTAS)
        .order("scheduled_date")
        .order("scheduled_start")
        // Só um teto: o cartão mostra as primeiras e diz quantas faltam, e com
        // dez a conta saía errada numa semana cheia.
        .limit(100)
    ),
    lerAReceber(supabase, workshopId),
    // "A pagar" é o que cabe a este mês: o que vence até o último dia dele. A
    // parcela de janeiro só entra em janeiro, como já era na lista do
    // Financeiro. Sem data inicial de propósito — conta vencida e não paga de
    // um mês anterior continua devida, e sumir na virada seria pior.
    // Quem não tem vencimento vale pela data do lançamento.
    ler<PendingExpenseRow[]>(
      "as contas a pagar",
      supabase
        .from("financial_transactions")
        .select(
          "id, description, amount, transaction_date, due_date, category, payment_status"
        )
        .eq("workshop_id", workshopId)
        .eq("type", "despesa")
        .in("payment_status", ["pendente", "parcial"])
        .or(
          `due_date.lte.${fimDoMes},and(due_date.is.null,transaction_date.lte.${fimDoMes})`
        )
        .order("due_date", { ascending: true })
        .limit(100)
    ),
    contarSemConta(supabase, workshopId),
    contar(
      "os orçamentos",
      supabase
        .from("quotes")
        .select("id", { count: "exact", head: true })
        .eq("workshop_id", workshopId)
        .eq("status", "pendente")
    ),
    contar(
      "os cadastros incompletos",
      supabase
        .from("clients")
        .select("id", { count: "exact", head: true })
        .eq("workshop_id", workshopId)
        .eq("pre_cadastro", true)
    ),
    contar(
      "os veículos sem placa",
      supabase
        .from("vehicles")
        .select("id, clients!inner(workshop_id)", { count: "exact", head: true })
        .eq("clients.workshop_id", workshopId)
        .is("plate", null)
    ),
    loadOpenNotes(supabase, workshopId),
  ]);

  return {
    caixa: lancamentos && caixaPorMes(lancamentos, meses),
    open_orders: abertos,
    completed_orders_month: concluidos,
    total_clients: clientes,
    weekAppointments: agenda,
    unpaidOrders: aReceber,
    pendingExpenses: aPagar,
    todos: {
      unassignedTransactions: semConta,
      pendingQuotes: orcamentos,
      preRegisteredClients: preCadastros,
      vehiclesWithoutPlate: semPlaca,
    },
    notes: notas,
  };
}

async function lerAReceber(supabase: SupabaseClient, workshopId: string) {
  const ordens = await ler<UnpaidOrderRow[]>(
    "as contas a receber",
    supabase
      .from("service_orders")
      .select(
        "id, total_amount, completed_at, opened_at, payment_status, clients(name, phone), service_order_items(services(name))"
      )
      .eq("workshop_id", workshopId)
      .eq("status", "finalizada")
      .in("payment_status", ["pendente", "parcial"])
      // Serviço de cortesia não tem o que receber: sem isto a lavagem que
      // você deu de graça fica para sempre em "a receber", e vencida, porque
      // nenhum pagamento de R$ 0,00 vai acontecer para fechá-la.
      .gt("total_amount", 0)
      .order("completed_at", { ascending: false })
      .limit(100)
  );
  if (!ordens || ordens.length === 0) return ordens;

  const vencimentos = await ler<
    { service_order_id: string; due_date: string | null }[]
  >(
    "os vencimentos",
    supabase
      .from("financial_transactions")
      .select("service_order_id, due_date")
      .eq("workshop_id", workshopId)
      .eq("type", "receita")
      .in(
        "service_order_id",
        ordens.map((ordem) => ordem.id)
      )
  );
  // Sem os vencimentos não dá para dizer o que está vencido.
  if (!vencimentos) return null;

  const porOrdem = new Map(
    vencimentos.map((linha) => [linha.service_order_id, linha.due_date])
  );
  return ordens.map((ordem) => ({
    ...ordem,
    due_date:
      porOrdem.get(ordem.id) ??
      (ordem.completed_at ?? ordem.opened_at)?.slice(0, 10) ??
      null,
  }));
}

/** "Não classificado" é a conta genérica da migration 031, não ausência de
 *  conta: lançamento parado nela ainda não foi atribuído a caixa ou banco. */
async function contarSemConta(supabase: SupabaseClient, workshopId: string) {
  const generica = await ler<{ id: string }[]>(
    "a conta genérica",
    supabase
      .from("financial_accounts")
      .select("id")
      .eq("workshop_id", workshopId)
      .eq("name", DEFAULT_ACCOUNT_NAME)
      .limit(1)
  );
  if (!generica) return null;

  return contar(
    "os lançamentos sem conta",
    supabase
      .from("financial_transactions")
      .select("id", { count: "exact", head: true })
      .eq("workshop_id", workshopId)
      .or(
        generica[0]
          ? `account_id.is.null,account_id.eq.${generica[0].id}`
          : "account_id.is.null"
      )
      .neq("payment_status", "cancelado")
  );
}
