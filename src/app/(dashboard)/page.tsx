import { DashboardBoard } from "@/components/dashboard/dashboard-board";
import type { MonthChartData } from "@/components/finance/revenue-expense-chart";
import type {
  AppointmentRow,
  DashboardData,
  DashboardTodo,
  NextAppointment,
  PendingExpenseRow,
  UnpaidOrderRow,
} from "@/lib/dashboard/types";
import { loadOpenNotes, type DashboardNote } from "@/lib/dashboard/notes";
import { createClient } from "@/lib/supabase/server";
import { cashDate, getMonthlyRevenue, isPaidCashStatus } from "@/lib/finance/cash";
import { DEFAULT_ACCOUNT_NAME, toMoneyNumber } from "@/lib/finance/types";
import {
  DEFAULT_TIME_ZONE,
  addDaysToDateKey,
  addMonthsToYearMonth,
  dateKeyInTimeZone,
  formatZonedDate,
  getZonedDateTime,
  getZonedHour,
  isMissingTimezoneError,
  monthRangeKeys,
  resolveTimeZone,
} from "@/lib/timezone";

function capitalize(value: string) {
  return value.charAt(0).toLocaleUpperCase("pt-BR") + value.slice(1);
}

function getGreeting(date: Date, timeZone: string) {
  const hour = getZonedHour(date, timeZone);
  if (hour >= 4 && hour < 12) return "Bom dia";
  if (hour >= 12 && hour < 18) return "Boa tarde";
  return "Boa noite";
}

function getDisplayName(fullName?: string | null, email?: string | null) {
  const name = fullName?.trim() || email?.split("@")[0]?.trim();
  const firstName = name?.split(/\s+/)[0];
  return firstName ? capitalize(firstName) : "usuário";
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const now = new Date();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let profile: { workshop_id: string | null; full_name: string | null } | null =
    null;

  if (user) {
    const { data } = await supabase
      .from("profiles")
      .select("workshop_id, full_name")
      .eq("id", user.id)
      .single();
    profile = data;
  }

  let stats = {
    monthly_revenue: 0,
    open_orders: 0,
    completed_orders_month: 0,
    total_clients: 0,
  };

  let weekAppointments: AppointmentRow[] = [];
  let nextTodayAppointment: NextAppointment | null = null;
  let unpaidOrders: UnpaidOrderRow[] = [];
  let pendingExpenses: PendingExpenseRow[] = [];
  let monthlyChartData: MonthChartData[] = [];
  let maxChartValue = 1;
  let notes: DashboardNote[] | null = null;
  let todos: DashboardTodo = {
    unassignedTransactions: 0,
    pendingQuotes: 0,
    preRegisteredClients: 0,
    vehiclesWithoutPlate: 0,
  };

  let timeZone = DEFAULT_TIME_ZONE;
  let todayDateKey = dateKeyInTimeZone(now, timeZone);

  if (profile?.workshop_id) {
    const workshopId = profile.workshop_id;

    const { data: workshop, error: timezoneError } = await supabase
      .from("workshops")
      .select("timezone")
      .eq("id", workshopId)
      .maybeSingle();

    if (!timezoneError) {
      timeZone = resolveTimeZone(workshop?.timezone);
    } else if (!isMissingTimezoneError(timezoneError)) {
      timeZone = DEFAULT_TIME_ZONE;
    }

    const todayStr = dateKeyInTimeZone(now, timeZone);
    todayDateKey = todayStr;
    const weekEndStr = addDaysToDateKey(todayStr, 6);
    const { start: monthStart, end: monthEnd } = monthRangeKeys(now, timeZone);
    const zonedNow = getZonedDateTime(now, timeZone);

    const { data: statsData } = await supabase
      .from("dashboard_stats")
      .select("*")
      .eq("workshop_id", workshopId)
      .single();

    const { count: openCount } = await supabase
      .from("service_orders")
      .select("id", { count: "exact", head: true })
      .eq("workshop_id", workshopId)
      .in("status", ["aberta", "em_andamento"]);

    const { count: completedCount } = await supabase
      .from("service_orders")
      .select("id", { count: "exact", head: true })
      .eq("workshop_id", workshopId)
      .eq("status", "finalizada")
      .gte("scheduled_date", monthStart)
      .lte("scheduled_date", monthEnd);

    const monthlyRevenue = await getMonthlyRevenue(
      supabase,
      workshopId,
      monthStart,
      monthEnd
    );

    if (statsData) {
      stats = {
        monthly_revenue: monthlyRevenue,
        open_orders: openCount ?? 0,
        completed_orders_month: completedCount ?? 0,
        total_clients: Number(statsData.total_clients),
      };
    } else {
      stats = {
        ...stats,
        monthly_revenue: monthlyRevenue,
        open_orders: openCount ?? 0,
        completed_orders_month: completedCount ?? 0,
      };
    }

    const { data: weekData } = await supabase
      .from("service_orders")
      .select(
        "id, scheduled_date, scheduled_start, status, clients(name, phone), service_order_items(services(name))"
      )
      .eq("workshop_id", workshopId)
      .not("scheduled_date", "is", null)
      .gte("scheduled_date", todayStr)
      .lte("scheduled_date", weekEndStr)
      .in("status", ["aberta", "em_andamento"])
      .order("scheduled_date")
      .order("scheduled_start")
      // Só um teto: o cartão mostra as primeiras e diz quantas faltam, e com
      // dez a conta saía errada numa semana cheia.
      .limit(100);

    weekAppointments = (weekData as AppointmentRow[] | null) ?? [];

    const { data: nextData } = await supabase
      .from("service_orders")
      .select("scheduled_start, clients(name)")
      .eq("workshop_id", workshopId)
      .eq("scheduled_date", todayStr)
      .in("status", ["aberta", "em_andamento"])
      .order("scheduled_start")
      .limit(1)
      .maybeSingle();

    nextTodayAppointment = (nextData ?? null) as NextAppointment | null;

    const { data: unpaidData } = await supabase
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
      .limit(100);

    unpaidOrders = (unpaidData as UnpaidOrderRow[] | null) ?? [];

    if (unpaidOrders.length > 0) {
      const { data: dueRows } = await supabase
        .from("financial_transactions")
        .select("service_order_id, due_date")
        .eq("workshop_id", workshopId)
        .eq("type", "receita")
        .in(
          "service_order_id",
          unpaidOrders.map((order) => order.id)
        );
      const dueByOrder = new Map(
        ((dueRows ?? []) as { service_order_id: string | null; due_date: string | null }[])
          .filter((row) => row.service_order_id)
          .map((row) => [row.service_order_id as string, row.due_date])
      );
      unpaidOrders = unpaidOrders.map((order) => ({
        ...order,
        due_date: dueByOrder.get(order.id) ?? (order.completed_at ?? order.opened_at)?.slice(0, 10) ?? null,
      }));
    }

    // "A pagar" é o que cabe a este mês: o que vence até o último dia dele. A
    // parcela de janeiro só entra em janeiro, como já era na lista do
    // Financeiro. Sem data inicial de propósito — conta vencida e não paga de
    // um mês anterior continua devida, e sumir na virada seria pior.
    // Quem não tem vencimento vale pela data do lançamento.
    const pendingWithDue = await supabase
      .from("financial_transactions")
      .select(
        "id, description, amount, transaction_date, due_date, category, payment_status"
      )
      .eq("workshop_id", workshopId)
      .eq("type", "despesa")
      .in("payment_status", ["pendente", "parcial"])
      .or(
        `due_date.lte.${monthEnd},and(due_date.is.null,transaction_date.lte.${monthEnd})`
      )
      .order("due_date", { ascending: true })
      .limit(100);

    if (!pendingWithDue.error) {
      pendingExpenses = (pendingWithDue.data as PendingExpenseRow[] | null) ?? [];
    } else {
      const { data: pendingExpenseData, error: pendingExpenseError } =
        await supabase
          .from("financial_transactions")
          .select(
            "id, description, amount, transaction_date, category, payment_status"
          )
          .eq("workshop_id", workshopId)
          .eq("type", "despesa")
          .in("payment_status", ["pendente", "parcial"])
          .lte("transaction_date", monthEnd)
          .order("transaction_date", { ascending: false })
          .limit(100);

      if (!pendingExpenseError) {
        pendingExpenses = (pendingExpenseData as PendingExpenseRow[] | null) ?? [];
      }
    }

    const sixMonthsAgo = addMonthsToYearMonth(zonedNow.year, zonedNow.month, -5);
    const sixMonthsAgoStr = `${sixMonthsAgo.year}-${String(sixMonthsAgo.month).padStart(2, "0")}-01`;
    type ChartTxRow = {
      type: string;
      amount: string | number;
      transaction_date: string;
      payment_status?: string | null;
      effective_date?: string | null;
    };

    const cashChart = await supabase
      .from("financial_transactions")
      .select("type, amount, transaction_date, payment_status, effective_date")
      .eq("workshop_id", workshopId);

    let txRows: ChartTxRow[] = [];
    if (!cashChart.error) {
      txRows = (cashChart.data ?? []) as ChartTxRow[];
    } else {
      const legacyChart = await supabase
        .from("financial_transactions")
        .select("type, amount, transaction_date")
        .eq("workshop_id", workshopId)
        .gte("transaction_date", sixMonthsAgoStr);
      txRows = (legacyChart.data ?? []) as ChartTxRow[];
    }

    monthlyChartData = Array.from({ length: 6 }, (_, idx) => {
      const monthParts = addMonthsToYearMonth(zonedNow.year, zonedNow.month, -5 + idx);
      const date = new Date(monthParts.year, monthParts.month - 1, 1);
      const monthPrefix = `${monthParts.year}-${String(monthParts.month).padStart(2, "0")}`;
      const monthStartKey = `${monthPrefix}-01`;
      const monthEndKey = `${monthPrefix}-${String(new Date(monthParts.year, monthParts.month, 0).getDate()).padStart(2, "0")}`;
      const label = date
        .toLocaleDateString("pt-BR", { month: "short" })
        .replace(".", "");
      const monthTx = txRows.filter((tx) => {
        if (!isPaidCashStatus(tx.payment_status)) return false;
        const dateValue = cashDate({
          effective_date: tx.effective_date,
          transaction_date: tx.transaction_date,
        });
        return dateValue >= monthStartKey && dateValue <= monthEndKey;
      });
      const revenue = monthTx
        .filter((tx) => tx.type === "receita")
        .reduce((sum, tx) => sum + toMoneyNumber(tx.amount), 0);
      const expense = monthTx
        .filter((tx) => tx.type === "despesa")
        .reduce((sum, tx) => sum + toMoneyNumber(tx.amount), 0);
      return { label, revenue, expense };
    });

    maxChartValue = Math.max(
      1,
      ...monthlyChartData.flatMap((m) => [m.revenue, m.expense])
    );

    // Pendências invisíveis. Cada consulta pode falhar sozinha (tabela ou coluna
    // que a oficina ainda não migrou) sem derrubar o resto do dashboard.
    // "Não classificado" é a conta genérica da migration 031, não ausência de
    // conta: lançamento parado nela ainda não foi atribuído a caixa ou banco.
    const { data: fallbackAccount } = await supabase
      .from("financial_accounts")
      .select("id")
      .eq("workshop_id", workshopId)
      .eq("name", DEFAULT_ACCOUNT_NAME)
      .maybeSingle();

    const unclassifiedFilter = fallbackAccount?.id
      ? `account_id.is.null,account_id.eq.${fallbackAccount.id}`
      : "account_id.is.null";

    const [
      openNotes,
      unassigned,
      pendingQuotes,
      preRegistered,
      platelessVehicles,
    ] = await Promise.all([
      loadOpenNotes(supabase, workshopId),
      supabase
        .from("financial_transactions")
        .select("id", { count: "exact", head: true })
        .eq("workshop_id", workshopId)
        .or(unclassifiedFilter)
        .neq("payment_status", "cancelado"),
      supabase
        .from("quotes")
        .select("id", { count: "exact", head: true })
        .eq("workshop_id", workshopId)
        .eq("status", "pendente"),
      supabase
        .from("clients")
        .select("id", { count: "exact", head: true })
        .eq("workshop_id", workshopId)
        .eq("pre_cadastro", true),
      supabase
        .from("vehicles")
        .select("id, clients!inner(workshop_id)", { count: "exact", head: true })
        .eq("clients.workshop_id", workshopId)
        .is("plate", null),
    ]);

    notes = openNotes;
    todos = {
      unassignedTransactions: unassigned.count ?? 0,
      pendingQuotes: pendingQuotes.count ?? 0,
      preRegisteredClients: preRegistered.count ?? 0,
      vehiclesWithoutPlate: platelessVehicles.count ?? 0,
    };
  }

  const data: DashboardData = {
    todos,
    greeting: getGreeting(now, timeZone),
    greetingName: getDisplayName(profile?.full_name, user?.email),
    dateLabel: formatZonedDate(now, timeZone),
    stats,
    weekAppointments,
    todayDateKey,
    nextTodayAppointment,
    unpaidOrders,
    pendingExpenses,
    monthlyChartData,
    maxChartValue,
    workshopId: profile?.workshop_id ?? null,
    notes,
  };

  return <DashboardBoard data={data} />;
}
