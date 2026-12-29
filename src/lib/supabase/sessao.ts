import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export interface PerfilDaSessao {
  workshopId: string | null;
  fullName: string | null;
  timezone: string | null;
}

/**
 * Quem está pedindo a página e de que oficina é. Só no servidor.
 *
 * O menu e a página faziam as mesmas perguntas, cada um por sua conta e uma
 * depois da outra. O `cache` do React vale só dentro de um pedido: os dois
 * dividem a resposta, e a de uma pessoa nunca chega em outra.
 */
export const lerSessao = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, perfil: null };

  const { data, error } = await supabase
    .from("profiles")
    .select("workshop_id, full_name, workshops(timezone)")
    .eq("id", user.id)
    .maybeSingle();
  if (error) console.error("sessão: falha ao ler o perfil", error);
  if (!data) return { supabase, user, perfil: null };

  const oficina = data.workshops as
    | { timezone: string | null }
    | { timezone: string | null }[]
    | null;
  const perfil: PerfilDaSessao = {
    workshopId: (data.workshop_id as string | null) ?? null,
    fullName: (data.full_name as string | null) ?? null,
    timezone: (Array.isArray(oficina) ? oficina[0] : oficina)?.timezone ?? null,
  };
  return { supabase, user, perfil };
});
