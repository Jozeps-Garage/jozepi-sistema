"use client";

import { useEffect } from "react";
import {
  AgendaWidget,
  CashflowWidget,
  ClientsWidget,
  RevenueWidget,
  ServicesWidget,
} from "@/components/dashboard/dashboard-widgets";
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

      {/* No celular o que se deve vem antes da agenda; no computador a agenda
          sobe para o lado do faturamento, onde sobra espaço. */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:grid-rows-[auto_1fr_auto] lg:gap-4">
        <div className="col-span-2 lg:row-span-2">
          <RevenueWidget data={data} />
        </div>
        <div className="col-span-2 grid grid-cols-2 gap-3 lg:col-span-1 lg:gap-4">
          <ServicesWidget data={data} />
          <ClientsWidget data={data} />
        </div>
        <div className="order-last col-span-2 lg:order-none lg:col-span-1">
          <AgendaWidget data={data} />
        </div>
        <div className="col-span-2 lg:col-span-3">
          <CashflowWidget data={data} />
        </div>
      </div>
    </div>
  );
}
