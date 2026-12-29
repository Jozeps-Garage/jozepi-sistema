"use client";

import { useEffect } from "react";
import { AvisoDeFalha } from "@/components/dashboard/aviso-de-falha";
import {
  AgendaWidget,
  CashflowWidget,
  ClientsWidget,
  RevenueWidget,
  ServicesWidget,
} from "@/components/dashboard/dashboard-widgets";
import { NotesWidget } from "@/components/dashboard/notes-widget";
import { TodoBell } from "@/components/dashboard/todo-bell";
import type { DashboardData } from "@/lib/dashboard/types";

const LEGACY_LAYOUT_STORAGE_KEY = "auto-estetica-dashboard-layout";

export function DashboardBoard({ data }: { data: DashboardData }) {
  useEffect(() => {
    try {
      window.localStorage.removeItem(LEGACY_LAYOUT_STORAGE_KEY);
    } catch {
      // Ignora falhas de armazenamento local.
    }
  }, []);

  const falhou = [
    data.caixa,
    data.open_orders,
    data.completed_orders_month,
    data.total_clients,
    data.weekAppointments,
    data.unpaidOrders,
    data.pendingExpenses,
  ].includes(null);

  return (
    <div className="dashboard-page">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title">
            {data.greeting}, {data.greetingName}
          </h1>
          <p className="page-subtitle">{data.dateLabel}</p>
        </div>
        <TodoBell data={data} />
      </div>

      {falhou && <AvisoDeFalha />}

      {/* Duas colunas soltas, e não uma grade: cada cartão fica da altura do
          que tem dentro, em vez de esticar para acompanhar o vizinho. As notas
          pegam a sobra, que é onde espaço em branco serve para alguma coisa.

          As duas listas que crescem, contas e agenda, ficam uma de cada lado:
          juntas na direita, numa semana cheia elas desciam a página sozinhas,
          com a esquerda vazia.

          No celular as colunas se desfazem (`contents`) e a ordem é outra: as
          notas primeiro, para dar de cara com elas, e o que se deve antes da
          agenda. */}
      <div className="flex flex-col gap-3 lg:flex-row lg:gap-4">
        <div className="contents lg:flex lg:min-w-0 lg:flex-[2] lg:flex-col lg:gap-4">
          <div className="order-2">
            <RevenueWidget data={data} />
          </div>
          <div className="contents lg:order-3 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:items-start lg:gap-4">
            <div className="order-3 grid grid-cols-2 gap-3 lg:grid-cols-1 lg:gap-4">
              <ServicesWidget data={data} />
              <ClientsWidget data={data} />
            </div>
            <div className="order-5 min-w-0">
              <AgendaWidget data={data} />
            </div>
          </div>
        </div>
        <div className="contents lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-4">
          {data.workshopId && (
            <div className="order-1 empty:hidden lg:flex-1">
              <NotesWidget
                workshopId={data.workshopId}
                initialNotes={data.notes}
              />
            </div>
          )}
          <div className="order-4">
            <CashflowWidget data={data} />
          </div>
        </div>
      </div>
    </div>
  );
}
