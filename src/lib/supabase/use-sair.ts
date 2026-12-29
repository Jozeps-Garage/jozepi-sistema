"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { forgetOwnWorkshop } from "@/lib/supabase/current-profile";

/** Sai da conta e volta ao login. */
export function useSair() {
  const router = useRouter();

  return async function sair() {
    const supabase = createClient();
    await supabase.auth.signOut();
    // A oficina fica guardada na aba enquanto ela viver; sem isto, quem
    // entrasse em seguida herdaria a oficina de quem saiu.
    forgetOwnWorkshop();
    router.push("/login");
    router.refresh();
  };
}
