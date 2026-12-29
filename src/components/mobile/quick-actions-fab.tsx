"use client";

import {
  CalendarPlus,
  TrendDown,
  TrendUp,
  UserPlus,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  temAlgoAberto,
  subscribeBodyScrollLock,
} from "@/lib/utils/body-scroll-lock";
import { fetchClients, fetchServices } from "@/lib/agenda/queries";
import type { AgendaService } from "@/lib/agenda/types";
import type { Posicao } from "@/lib/utils/botao-mais";
import { avisarRegistroRapido } from "@/lib/utils/registro-rapido";
import type { Client } from "@/types/client";
import { BotaoMais, type AcaoRapida } from "@/components/mobile/botao-mais";
import { Toast, type ToastState } from "@/components/mobile/toast";
import { ClientSheet } from "@/components/mobile/sheets/client-sheet";
import {
  AppointmentSheet,
  type LeituraDasListas,
} from "@/components/mobile/sheets/appointment-sheet";
import { TransactionSheet } from "@/components/mobile/sheets/transaction-sheet";

type SheetKey = "client" | "appointment" | "expense" | "revenue";

// Nomes curtos, para caberem dentro de cada círculo.
const ACOES: AcaoRapida<SheetKey>[] = [
  { key: "client", label: "Cliente", icon: UserPlus, cor: "text-primary" },
  { key: "appointment", label: "Agendar", icon: CalendarPlus, cor: "text-premium-ink" },
  { key: "expense", label: "Despesa", icon: TrendDown, cor: "text-danger" },
  { key: "revenue", label: "Receita", icon: TrendUp, cor: "text-success" },
];

/**
 * Acesso rápido: o botão "+" e os quatro cadastros que ele abre, em todas as
 * páginas do sistema.
 */
export function QuickActionsFab({
  workshopId,
  posicaoGuardada,
}: {
  workshopId: string;
  posicaoGuardada: Posicao | null;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [clients, setClients] = useState<Client[]>([]);
  const [services, setServices] = useState<AgendaService[]>([]);
  const [leitura, setLeitura] = useState<LeituraDasListas>("lendo");
  const [openSheet, setOpenSheet] = useState<SheetKey | null>(null);
  // Cada abertura monta o formulário do zero. Ele ficava vivo com o app: aberto
  // de um dia para o outro, o agendamento vinha preenchido com a data de ontem.
  const [abertura, setAbertura] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);
  // Com um formulário aberto o botão sai da tela, senão pousa nos campos.
  const dialogoAberto = useSyncExternalStore(
    subscribeBodyScrollLock,
    temAlgoAberto,
    () => false
  );

  /** Lê ao abrir as opções, e não ao abrir a página: quando ele escolhe
   *  Agendar, as listas já chegaram, e quem só navega não paga por elas. */
  const lerListas = useCallback(async () => {
    setLeitura("lendo");
    const [clientsRes, servicesRes] = await Promise.all([
      fetchClients(supabase, workshopId),
      fetchServices(supabase, workshopId),
    ]);
    if (clientsRes.data) setClients(clientsRes.data as unknown as Client[]);
    if (servicesRes.data) setServices(servicesRes.data as unknown as AgendaService[]);
    setLeitura(clientsRes.error || servicesRes.error ? "falhou" : "pronto");
  }, [supabase, workshopId]);

  function notify(tone: "success" | "error", message: string) {
    setToast({ id: Date.now(), tone, message });
    if (tone !== "success") return;
    // O Início vem pronto do servidor; as outras páginas ouvem o aviso.
    avisarRegistroRapido();
    router.refresh();
  }

  function abrirFolha(key: SheetKey) {
    setAbertura((atual) => atual + 1);
    setOpenSheet(key);
  }

  return (
    <>
      <BotaoMais
        acoes={ACOES}
        posicaoGuardada={posicaoGuardada}
        escondido={dialogoAberto}
        onAbrir={() => void lerListas()}
        onEscolher={abrirFolha}
      />

      <ClientSheet
        key={`cliente-${abertura}`}
        open={openSheet === "client"}
        onClose={() => setOpenSheet(null)}
        supabase={supabase}
        workshopId={workshopId}
        onDone={notify}
      />
      <AppointmentSheet
        key={`agendamento-${abertura}`}
        open={openSheet === "appointment"}
        onClose={() => setOpenSheet(null)}
        supabase={supabase}
        workshopId={workshopId}
        clients={clients}
        services={services}
        leitura={leitura}
        onReler={() => void lerListas()}
        onServiceCreated={(service) => setServices((prev) => [...prev, service])}
        onDone={notify}
      />
      <TransactionSheet
        open={openSheet === "expense"}
        onClose={() => setOpenSheet(null)}
        supabase={supabase}
        workshopId={workshopId}
        type="despesa"
        onDone={notify}
      />
      <TransactionSheet
        open={openSheet === "revenue"}
        onClose={() => setOpenSheet(null)}
        supabase={supabase}
        workshopId={workshopId}
        type="receita"
        onDone={notify}
      />
      <Toast toast={toast} onDone={() => setToast(null)} />
    </>
  );
}
