import type { SupabaseClient } from "@supabase/supabase-js";
import {
  SUPPLIER_SELECT_FIELDS,
  SUPPLIER_SELECT_LEGACY,
  isMissingSupplierColumn,
} from "@/lib/suppliers/save";

export interface Supplier {
  id: string;
  /** Razão social. O que as telas mostram é `supplierLabel`. */
  name: string;
  tradeName: string;
  contactName: string;
  phone: string;
  email: string;
  document: string;
  cityState: string;
  address: string;
  zipCode: string;
  category: string;
  notes: string;
}

/** Nome de fachada quando existe; senão a razão social. */
export function supplierLabel(supplier: Pick<Supplier, "name" | "tradeName">) {
  return supplier.tradeName.trim() || supplier.name;
}

export function mapSupplierRow(row: Record<string, unknown>): Supplier {
  const texto = (coluna: string) =>
    typeof row[coluna] === "string" ? (row[coluna] as string) : "";
  return {
    id: String(row.id),
    name: texto("name"),
    tradeName: texto("trade_name"),
    contactName: texto("contact_name"),
    phone: texto("phone"),
    email: texto("email"),
    document: texto("document"),
    cityState: texto("city_state"),
    address: texto("address"),
    zipCode: texto("zip_code"),
    category: texto("category") || "Outros",
    notes: texto("notes"),
  };
}

/** Pelo nome que aparece na tela, e não pela razão social. */
export function sortSuppliers(list: readonly Supplier[]) {
  return [...list].sort((a, b) =>
    supplierLabel(a).localeCompare(supplierLabel(b), "pt-BR", { sensitivity: "base" })
  );
}

export async function loadSuppliers(supabase: SupabaseClient, workshopId: string) {
  const ler = (campos: string) =>
    supabase.from("suppliers").select(campos).eq("workshop_id", workshopId);

  let resultado = await ler(SUPPLIER_SELECT_FIELDS);
  // Banco sem a 043: lê sem fantasia e endereço.
  if (isMissingSupplierColumn(resultado.error)) {
    resultado = await ler(SUPPLIER_SELECT_LEGACY);
  }
  if (resultado.error) throw new Error(resultado.error.message);
  return sortSuppliers(
    ((resultado.data as unknown as Record<string, unknown>[] | null) ?? []).map(
      mapSupplierRow
    )
  );
}
