import type { SupabaseClient } from "@supabase/supabase-js";

export type DashboardNote = { id: string; body: string; created_at: string };

/** O mesmo limite do CHECK da migration 058. */
export const NOTE_MAX_LENGTH = 500;

/**
 * As notas que faltam resolver. `null` quer dizer "não deu para ler" — inclusive
 * porque a migration 058 ainda não rodou — e a tela esconde o cartão, em vez de
 * oferecer um campo que não salva.
 */
export async function loadOpenNotes(
  supabase: SupabaseClient,
  workshopId: string
): Promise<DashboardNote[] | null> {
  const { data, error } = await supabase
    .from("dashboard_notes")
    .select("id, body, created_at")
    .eq("workshop_id", workshopId)
    .is("done_at", null)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return null;
  return (data ?? []) as DashboardNote[];
}
