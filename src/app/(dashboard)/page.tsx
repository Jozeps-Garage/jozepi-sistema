import { DashboardBoard } from "@/components/dashboard/dashboard-board";
import { carregarPainel } from "@/lib/dashboard/carregar";
import { lerSessao } from "@/lib/supabase/sessao";
import {
  dateKeyInTimeZone,
  formatZonedDate,
  getZonedHour,
  resolveTimeZone,
} from "@/lib/timezone";

function getGreeting(date: Date, timeZone: string) {
  const hour = getZonedHour(date, timeZone);
  if (hour >= 4 && hour < 12) return "Bom dia";
  if (hour >= 12 && hour < 18) return "Boa tarde";
  return "Boa noite";
}

function getDisplayName(fullName?: string | null, email?: string | null) {
  const name = fullName?.trim() || email?.split("@")[0]?.trim();
  const firstName = name?.split(/\s+/)[0];
  return firstName
    ? firstName.charAt(0).toLocaleUpperCase("pt-BR") + firstName.slice(1)
    : "usuário";
}

export default async function DashboardPage() {
  const { supabase, user, perfil } = await lerSessao();
  const now = new Date();
  const timeZone = resolveTimeZone(perfil?.timezone);
  const workshopId = perfil?.workshopId ?? null;

  return (
    <DashboardBoard
      data={{
        ...(await carregarPainel(supabase, workshopId, now, timeZone)),
        greeting: getGreeting(now, timeZone),
        greetingName: getDisplayName(perfil?.fullName, user?.email),
        dateLabel: formatZonedDate(now, timeZone),
        todayDateKey: dateKeyInTimeZone(now, timeZone),
        workshopId,
      }}
    />
  );
}
