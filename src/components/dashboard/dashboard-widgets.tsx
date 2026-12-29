"use client";

import { useState } from "react";
import Link from "next/link";
import {
  WarningCircle,
  WhatsappLogo,
} from "@phosphor-icons/react";
import { RevenueExpenseChart } from "@/components/finance/revenue-expense-chart";
import { formatCurrency } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { quandoNaAgenda } from "@/lib/dashboard/regras";
import type { DashboardData } from "@/lib/dashboard/types";
import { inDueAlertWindow, isOverdue } from "@/lib/finance/due";
import {
  buildWhatsAppUrl,
  formatShortDate,
  getClientName,
  getClientPhone,
  getServiceNames,
  getStatusClasses,
  getStatusLabel,
} from "@/lib/dashboard/types";

const CARD_LINK =
  "text-xs font-medium text-premium-ink transition-opacity hover:opacity-70";

/** No lugar do que não deu para ler. O aviso do topo explica. */
const SEM_LEITURA = "—";

const LINHAS_DA_AGENDA = 5;
const LINHAS_DE_CONTA = 3;

/** As primeiras linhas e um botão para o resto. Lista inteira empurrava a
 *  página, e com rolagem própria escondia linhas dentro do cartão. */
function useListaCurta<T>(itens: T[], limite: number) {
  const [aberta, setAberta] = useState(false);
  // Um botão no lugar de uma linha só não economiza nada.
  const cabe = itens.length <= limite + 1;
  return {
    visiveis: cabe || aberta ? itens : itens.slice(0, limite),
    botao: cabe ? null : (
      <button
        type="button"
        onClick={() => setAberta((atual) => !atual)}
        aria-expanded={aberta}
        className={`flex min-h-9 items-center ${CARD_LINK}`}
      >
        {aberta ? "Mostrar menos" : `Ver mais ${itens.length - limite}`}
      </button>
    ),
  };
}

/** O número do mês e a história dele no mesmo cartão: separados, o gráfico
 *  ficava no fim da página, longe do valor que ele explica. */
export function RevenueWidget({ data }: { data: DashboardData }) {
  const { caixa } = data;
  return (
    <div className="card-surface h-full">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Faturamento do mês</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight text-foreground">
            {caixa ? formatCurrency(caixa[caixa.length - 1].revenue) : SEM_LEITURA}
          </p>
        </div>
        <Link href="/financeiro" className={`shrink-0 ${CARD_LINK}`}>
          Ver financeiro
        </Link>
      </div>
      {caixa && (
        <RevenueExpenseChart
          data={caixa}
          maxValue={Math.max(1, ...caixa.flatMap((m) => [m.revenue, m.expense]))}
          compact
        />
      )}
    </div>
  );
}

export function ClientsWidget({ data }: { data: DashboardData }) {
  return (
    <Link href="/clientes" className="card-surface block h-full">
      <p className="text-sm text-muted">Clientes</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
        {data.total_clients ?? SEM_LEITURA}
      </p>
      <p className={`mt-1 ${CARD_LINK}`}>Ver todos</p>
    </Link>
  );
}

export function ServicesWidget({ data }: { data: DashboardData }) {
  const abertos = data.open_orders;
  return (
    <Link href="/agenda" className="card-surface block h-full">
      <p className="text-sm text-muted">Serviços do mês</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
        {data.completed_orders_month ?? SEM_LEITURA}
      </p>
      <p className={`mt-1 text-xs ${abertos ? "text-warning" : "text-muted"}`}>
        {abertos === null
          ? "Em aberto: —"
          : abertos === 0
            ? "Nenhum em aberto"
            : `${abertos} em aberto`}
      </p>
    </Link>
  );
}

export function AgendaWidget({ data }: { data: DashboardData }) {
  const { visiveis, botao } = useListaCurta(
    data.weekAppointments ?? [],
    LINHAS_DA_AGENDA
  );
  return (
    <div className="card-surface">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="section-title">Agenda da semana</h2>
        <Link href="/agenda" className={`shrink-0 ${CARD_LINK}`}>
          Ver agenda
        </Link>
      </div>

      {visiveis.length === 0 ? (
        <p className="text-sm text-muted">
          {data.weekAppointments ? "Nenhum agendamento esta semana" : SEM_LEITURA}
        </p>
      ) : (
        <ul className="space-y-1">
          {visiveis.map((appt) => {
            const clientName = getClientName(appt.clients);
            const service = getServiceNames(appt.service_order_items);
            const phone = getClientPhone(appt.clients);
            const waUrl = buildWhatsAppUrl(
              phone,
              clientName,
              service,
              appt.scheduled_date,
              appt.scheduled_start
            );
            const quando = quandoNaAgenda(appt, data.todayDateKey);
            return (
              <li
                key={appt.id}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-lg px-2 py-2",
                  quando.hoje && "bg-premium/10 ring-1 ring-premium/25"
                )}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <div className="w-14 shrink-0 whitespace-nowrap text-center">
                    <p
                      className={cn(
                        "text-[12px] font-medium",
                        quando.hoje ? "text-premium-ink" : "text-muted"
                      )}
                    >
                      {quando.dia}
                    </p>
                    {quando.hora && (
                      <p className="text-xs font-medium text-foreground">
                        {quando.hora}
                      </p>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {clientName}
                    </p>
                    {/* No celular a etiqueta tirava o lugar do nome. */}
                    <p className="truncate text-[12px] text-muted">
                      <span className="sm:hidden">
                        {getStatusLabel(appt.status)} ·{" "}
                      </span>
                      {service}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span
                    className={`hidden rounded-full px-2 py-0.5 text-[12px] font-semibold sm:inline ${getStatusClasses(appt.status)}`}
                  >
                    {getStatusLabel(appt.status)}
                  </span>
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Enviar mensagem para ${clientName}`}
                      aria-label={`Enviar mensagem para ${clientName}`}
                      className="-my-2 -mr-2 flex h-11 w-11 items-center justify-center rounded-full transition-opacity hover:opacity-70"
                    >
                      <WhatsappLogo
                        size={18}
                        weight="fill"
                        style={{ color: "#25D366" }}
                      />
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {botao}
    </div>
  );
}

export function CashflowWidget({ data }: { data: DashboardData }) {
  const today = data.todayDateKey;
  const unpaidOrders = [...(data.unpaidOrders ?? [])].sort((a, b) => {
    const aOverdue = isOverdue(
      { payment_status: a.payment_status, due_date: a.due_date },
      today
    );
    const bOverdue = isOverdue(
      { payment_status: b.payment_status, due_date: b.due_date },
      today
    );
    if (aOverdue !== bOverdue) return aOverdue ? -1 : 1;
    return (a.due_date ?? "").localeCompare(b.due_date ?? "");
  });
  const pendingExpenses = [...(data.pendingExpenses ?? [])].sort((a, b) => {
    const aDue = a.due_date || a.transaction_date;
    const bDue = b.due_date || b.transaction_date;
    const aOverdue = isOverdue({ payment_status: a.payment_status, due_date: aDue }, today);
    const bOverdue = isOverdue({ payment_status: b.payment_status, due_date: bDue }, today);
    if (aOverdue !== bOverdue) return aOverdue ? -1 : 1;
    return aDue.localeCompare(bDue);
  });
  const dueAlerts = [
    ...unpaidOrders.map((order) => ({
      payment_status: order.payment_status,
      due_date: order.due_date ?? null,
    })),
    ...pendingExpenses.map((expense) => ({
      payment_status: expense.payment_status,
      due_date: expense.due_date || expense.transaction_date,
    })),
  ].filter((item) => inDueAlertWindow(item, today));
  const overdueCount = dueAlerts.filter((item) => isOverdue(item, today)).length;
  const upcomingCount = dueAlerts.length - overdueCount;
  const linhasReceber = unpaidOrders.map((order) => {
    const vencimento = order.due_date ?? null;
    return {
      id: order.id,
      titulo: getClientName(order.clients),
      detalhe: getServiceNames(order.service_order_items),
      data: vencimento,
      valor: Number(order.total_amount ?? 0),
      vencida: isOverdue(
        {
          payment_status: order.payment_status,
          due_date: vencimento,
        },
        today
      ),
    };
  });
  const linhasPagar = pendingExpenses.map((expense) => {
    const due = expense.due_date || expense.transaction_date;
    return {
      id: expense.id,
      titulo: expense.description,
      detalhe: expense.category ?? "Despesa",
      data: due,
      valor: Number(expense.amount ?? 0),
      vencida: isOverdue(
        { payment_status: expense.payment_status, due_date: due },
        today
      ),
    };
  });

  return (
    <div className="card-surface">
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="section-title">Contas em aberto</h2>
        {dueAlerts.length > 0 && (
          <Link
            href="/financeiro"
            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-bold transition-opacity hover:opacity-80 ${
              overdueCount > 0
                ? "bg-danger/10 text-danger"
                : "bg-warning/10 text-warning"
            }`}
          >
            <WarningCircle size={11} weight="fill" aria-hidden />
            {overdueCount > 0
              ? `${overdueCount} vencida${overdueCount === 1 ? "" : "s"}`
              : "Contas a vencer"}
            {upcomingCount > 0 ? ` · ${upcomingCount} nos próximos 7 dias` : ""}
          </Link>
        )}
      </div>

      <div className="divide-y divide-border">
        <ContasEmAberto
          titulo="A receber"
          linhas={data.unpaidOrders && linhasReceber}
          tom="text-success"
        />
        <ContasEmAberto
          titulo="A pagar este mês"
          linhas={data.pendingExpenses && linhasPagar}
          tom="text-danger"
        />
      </div>
    </div>
  );
}

type LinhaDeConta = {
  id: string;
  titulo: string;
  detalhe: string;
  data: string | null;
  valor: number;
  vencida: boolean;
};

/** Uma linha só quando não há nada: o cartão cresce com as contas, e não antes. */
function ContasEmAberto({
  titulo,
  linhas: lidas,
  tom,
}: {
  titulo: string;
  /** `null`: não deu para ler, que é diferente de não ter nenhuma. */
  linhas: LinhaDeConta[] | null;
  tom: string;
}) {
  const linhas = lidas ?? [];
  const { visiveis, botao } = useListaCurta(linhas, LINHAS_DE_CONTA);
  return (
    <div className="py-2 last:pb-0">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm text-foreground">{titulo}</h3>
        {linhas.length === 0 ? (
          <span className="text-sm text-muted">{lidas ? "Nada" : SEM_LEITURA}</span>
        ) : (
          <span className={cn("text-sm font-semibold tabular-nums", tom)}>
            {formatCurrency(linhas.reduce((soma, l) => soma + l.valor, 0))}
          </span>
        )}
      </div>
      {linhas.length > 0 && (
        <ul className="mt-1">
          {visiveis.map((linha) => (
            <li
              key={linha.id}
              className="flex items-center justify-between gap-3 py-1.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {linha.titulo}
                </p>
                <p className="truncate text-xs text-muted">
                  {linha.vencida && (
                    <span className="font-semibold text-danger">Vencido · </span>
                  )}
                  {linha.data ? `${formatShortDate(linha.data)} · ` : ""}
                  {linha.detalhe}
                </p>
              </div>
              <span className="shrink-0 text-sm tabular-nums text-foreground">
                {formatCurrency(linha.valor)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {botao}
    </div>
  );
}
