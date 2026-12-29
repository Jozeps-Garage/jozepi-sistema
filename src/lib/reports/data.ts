import { createClient } from "@/lib/supabase/client";
import {
  montarLinha,
  type AtendimentoDaOS,
  type LancamentoDoBanco,
} from "@/lib/reports/linhas";
import { DEFAULT_TIME_ZONE, isMissingTimezoneError, resolveTimeZone } from "@/lib/timezone";
import type { ReportClient, ReportsSourceData } from "@/lib/reports/types";

type Supabase = ReturnType<typeof createClient>;

function firstRelation<T>(value: T | T[] | null | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

interface RawServiceRelation {
  name: string;
}

async function loadWorkshop(supabase: Supabase, workshopId: string) {
  const withTimezone = await supabase
    .from("workshops")
    .select("name, document, phone, address, logo_url, timezone")
    .eq("id", workshopId)
    .maybeSingle();

  if (!withTimezone.error) return withTimezone.data;

  if (isMissingTimezoneError(withTimezone.error)) {
    const { data } = await supabase
      .from("workshops")
      .select("name, document, phone, address, logo_url")
      .eq("id", workshopId)
      .maybeSingle();
    return data;
  }

  return null;
}

interface RawOrderItem {
  quantity: number | string | null;
  unit_price: number | string | null;
  subtotal: number | string | null;
  services: RawServiceRelation | RawServiceRelation[] | null;
}

interface RawClientRelation {
  id: string;
  name: string;
}

interface RawOrder {
  id: string;
  payment_status: string | null;
  clients: RawClientRelation | RawClientRelation[] | null;
  service_order_items: RawOrderItem[] | null;
}

/** Erro de leitura vira aviso na tela: sem isto a página mostrava R$ 0,00 como
 *  se nada tivesse entrado. */
function dadosOuErro<T>(
  { data, error }: { data: unknown; error: { message: string } | null },
  oQue: string
): T[] {
  if (error) {
    console.error(error);
    throw new Error(`Não foi possível carregar ${oQue}. Recarregue a página.`);
  }
  return (data as T[] | null) ?? [];
}

export async function fetchReportsSourceData(
  workshopId: string
): Promise<ReportsSourceData> {
  const supabase = createClient();

  const [workshopData, clientsResult, suppliersResult, ordersResult, transactionsResult] =
    await Promise.all([
      loadWorkshop(supabase, workshopId),
      supabase
        .from("clients")
        .select("id, name, phone, document, address")
        .eq("workshop_id", workshopId)
        .order("name", { ascending: true }),
      supabase
        .from("suppliers")
        .select("id, name, trade_name")
        .eq("workshop_id", workshopId),
      supabase
        .from("service_orders")
        .select(
          `
          id,
          payment_status,
          clients(id, name),
          service_order_items(
            quantity,
            unit_price,
            subtotal,
            services(name)
          )
        `
        )
        .eq("workshop_id", workshopId)
        .eq("status", "finalizada"),
      supabase
        .from("financial_transactions")
        .select(
          "id, type, description, amount, category, service_order_id, supplier_id, transaction_date, effective_date, due_date, payment_status, sequential_number"
        )
        .eq("workshop_id", workshopId)
        .order("transaction_date", { ascending: false }),
    ]);

  const clients = dadosOuErro<ReportClient>(clientsResult, "os clientes");

  // Fachada quando existe; a razão social é o que fica guardado em `name`.
  const suppliersById = new Map(
    dadosOuErro<{ id: string; name: string; trade_name: string | null }>(
      suppliersResult,
      "os fornecedores"
    ).map((s) => [s.id, s.trade_name?.trim() || s.name])
  );

  const ordersById = new Map(
    dadosOuErro<RawOrder>(ordersResult, "os serviços").map((order) => {
      const client = firstRelation(order.clients);
      const atendimento: AtendimentoDaOS = {
        clientId: client?.id ?? null,
        clientName: client?.name ?? null,
        paymentStatus: order.payment_status,
        items: (order.service_order_items ?? []).map((item) => {
          const quantity = Number(item.quantity) || 1;
          const unitPrice = Number(item.unit_price) || 0;
          return {
            name: firstRelation(item.services)?.name ?? "Serviço apagado",
            quantity,
            unitPrice,
            // `subtotal` é coluna gerada no banco; se vier vazia, recompõe.
            subtotal: Number(item.subtotal) || quantity * unitPrice,
          };
        }),
      };
      return [order.id, atendimento];
    })
  );

  const rows = dadosOuErro<LancamentoDoBanco>(
    transactionsResult,
    "os lançamentos"
  ).flatMap((lancamento) => {
    const linha = montarLinha(
      lancamento,
      lancamento.service_order_id
        ? ordersById.get(lancamento.service_order_id)
        : undefined,
      lancamento.supplier_id
        ? suppliersById.get(lancamento.supplier_id) ?? "Fornecedor removido"
        : ""
    );
    return linha ? [linha] : [];
  });

  const workshop = workshopData as {
    name?: string;
    document?: string | null;
    phone?: string | null;
    address?: string | null;
    logo_url?: string | null;
    timezone?: string | null;
  } | null;

  return {
    workshop: {
      name: workshop?.name ?? "Jozep's Garage",
      document: workshop?.document ?? null,
      phone: workshop?.phone ?? null,
      address: workshop?.address ?? null,
      logoUrl: workshop?.logo_url ?? null,
      timezone: resolveTimeZone(workshop?.timezone) || DEFAULT_TIME_ZONE,
    },
    clients,
    rows,
  };
}
