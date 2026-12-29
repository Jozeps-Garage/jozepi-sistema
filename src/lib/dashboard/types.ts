import type { DashboardNote } from "@/lib/dashboard/notes";
import type { MesDoCaixa } from "@/lib/dashboard/regras";

export type AppointmentClient = { name: string; phone: string | null };

export type AppointmentRow = {
  id: string;
  scheduled_date: string;
  scheduled_end_date: string | null;
  scheduled_start: string | null;
  scheduled_end: string | null;
  status: string;
  clients: AppointmentClient | AppointmentClient[] | null;
  service_order_items: {
    services: { name: string } | { name: string }[] | null;
  }[];
};

export type UnpaidOrderRow = {
  id: string;
  total_amount: number | string;
  completed_at: string | null;
  opened_at: string | null;
  payment_status: "pendente" | "parcial";
  due_date?: string | null;
  clients: AppointmentClient | AppointmentClient[] | null;
  service_order_items: {
    services: { name: string } | { name: string }[] | null;
  }[];
};

export type PendingExpenseRow = {
  id: string;
  description: string;
  amount: number | string;
  transaction_date: string;
  due_date?: string | null;
  category: string | null;
  payment_status: "pendente" | "parcial" | "pago" | "cancelado" | null;
};

/** Pendências que ninguém vê até alguém procurar. Zero some da tela. */
export type DashboardTodo = {
  unassignedTransactions: number | null;
  pendingQuotes: number | null;
  preRegisteredClients: number | null;
  vehiclesWithoutPlate: number | null;
};

/** O que vem do banco. Em todos, `null` é "não deu para ler", e nunca zero. */
export type DashboardPainel = {
  /** Os seis últimos meses; o último é o atual. */
  caixa: MesDoCaixa[] | null;
  open_orders: number | null;
  completed_orders_month: number | null;
  total_clients: number | null;
  weekAppointments: AppointmentRow[] | null;
  unpaidOrders: UnpaidOrderRow[] | null;
  pendingExpenses: PendingExpenseRow[] | null;
  todos: DashboardTodo;
  notes: DashboardNote[] | null;
};

export type DashboardData = DashboardPainel & {
  greetingName: string;
  greeting: string;
  dateLabel: string;
  todayDateKey: string;
  workshopId: string | null;
};

export function getClientName(
  clients: AppointmentRow["clients"]
): string {
  if (!clients) return "Cliente";
  if (Array.isArray(clients)) return clients[0]?.name ?? "Cliente";
  return clients.name;
}

export function getClientPhone(
  clients: AppointmentRow["clients"]
): string | null {
  if (!clients) return null;
  if (Array.isArray(clients)) return clients[0]?.phone ?? null;
  return clients.phone;
}

export function getServiceNames(
  items: AppointmentRow["service_order_items"]
): string {
  const names = items
    .map((item) => {
      if (!item.services) return null;
      if (Array.isArray(item.services)) return item.services[0]?.name ?? null;
      return item.services.name;
    })
    .filter(Boolean) as string[];
  return names.length > 0 ? names.join(", ") : "Serviço";
}

export function getStatusLabel(status: string) {
  if (status === "em_andamento") return "Confirmado";
  if (status === "aberta") return "Pendente";
  return "Pendente";
}

export function getStatusClasses(status: string) {
  if (status === "em_andamento") return "bg-premium/10 text-premium-ink";
  return "bg-warning/10 text-warning";
}


export function formatShortDate(dateStr: string) {
  const [year, month, day] = dateStr.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  }).format(date);
  return formatted.charAt(0).toLocaleUpperCase("pt-BR") + formatted.slice(1);
}

export function buildWhatsAppUrl(
  phone: string | null,
  clientName: string,
  service: string,
  date: string,
  time: string | null
): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  const phoneWithCode = digits.startsWith("55") ? digits : `55${digits}`;
  const [year, month, day] = date.split("-").map(Number);
  const dateObj = new Date(year, month - 1, day);
  const dateFmt = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "long",
  }).format(dateObj);
  const timePart = time ? ` às ${time.slice(0, 5)}` : "";
  const msg = `Olá ${clientName}! Confirmando seu agendamento de ${service} para ${dateFmt}${timePart}. Qualquer dúvida estou à disposição! 🚗`;
  return `https://wa.me/${phoneWithCode}?text=${encodeURIComponent(msg)}`;
}
