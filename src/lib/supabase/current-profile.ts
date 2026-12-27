import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * A resposta guardada no navegador, para a aba inteira.
 *
 * Toda página pergunta quem é o usuário e qual a oficina dele antes de
 * carregar qualquer dado, e as duas perguntas são sequenciais: são duas idas
 * ao servidor em série na frente de cada navegação, sempre com a mesma
 * resposta. Guardar a primeira tira essa espera das seguintes.
 *
 * Só no navegador: no servidor um módulo é compartilhado entre requisições de
 * pessoas diferentes, e aí guardar a oficina de uma entregaria a dela para a
 * próxima. Lá continua perguntando toda vez.
 */
let cachedOwnWorkshop: Promise<OwnWorkshop> | null = null;
let cachedUserId: string | null = null;
let watchingAuth = false;

interface OwnWorkshop {
  userId: string | null;
  workshopId: string | null;
  error: { message: string } | null;
}

/** Entrar ou sair com outra conta invalida o que está guardado. */
export function forgetOwnWorkshop() {
  cachedOwnWorkshop = null;
  cachedUserId = null;
}

/**
 * Enquanto a aba vive, nada mais perguntava ao servidor quem está logado — e
 * era justamente essa pergunta que, antes, derrubava na hora uma sessão
 * encerrada de outro aparelho. Sem isto, a aba esquecida continuaria achando
 * que está tudo bem e só as consultas de dados falhariam, com um erro que não
 * explica a causa.
 *
 * Renovação de token não mexe no que está guardado: é o mesmo usuário.
 */
function watchAuthChanges(supabase: SupabaseClient) {
  if (watchingAuth) return;
  watchingAuth = true;

  supabase.auth.onAuthStateChange((event, session) => {
    const userId = session?.user?.id ?? null;
    const outraConta = cachedUserId !== null && userId !== cachedUserId;
    if (event === "SIGNED_OUT" || outraConta) forgetOwnWorkshop();
  });
}

export async function fetchOwnWorkshop(
  supabase: SupabaseClient
): Promise<OwnWorkshop> {
  if (typeof window === "undefined") return queryOwnWorkshop(supabase);

  watchAuthChanges(supabase);

  if (!cachedOwnWorkshop) {
    const pending = queryOwnWorkshop(supabase);
    cachedOwnWorkshop = pending;
    // Erro não fica guardado: sessão expirada ou rede fora voltariam para
    // sempre, mesmo depois de o problema passar.
    pending
      .then((resultado) => {
        if (resultado.error) forgetOwnWorkshop();
        else cachedUserId = resultado.userId;
      })
      .catch(() => forgetOwnWorkshop());
  }

  return cachedOwnWorkshop;
}

async function queryOwnWorkshop(supabase: SupabaseClient): Promise<OwnWorkshop> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      userId: null as string | null,
      workshopId: null as string | null,
      error: { message: userError?.message ?? "Usuário não encontrado." },
    };
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("workshop_id")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    return {
      userId: user.id,
      workshopId: null as string | null,
      error: { message: error.message },
    };
  }

  if (!data?.workshop_id) {
    return {
      userId: user.id,
      workshopId: null as string | null,
      error: { message: "Oficina não encontrada." },
    };
  }

  return {
    userId: user.id,
    workshopId: data.workshop_id as string,
    error: null,
  };
}
