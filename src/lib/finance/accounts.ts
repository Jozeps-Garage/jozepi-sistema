import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_ACCOUNT_NAME,
  isAccountType,
  toMoneyNumber,
  type FinancialAccount,
  type FinancialAccountType,
} from "@/lib/finance/types";

function normalizeAccount(row: Record<string, unknown>): FinancialAccount {
  return {
    id: String(row.id),
    workshop_id: String(row.workshop_id),
    name: String(row.name ?? DEFAULT_ACCOUNT_NAME),
    type: isAccountType(row.type) ? row.type : "outro",
    initial_balance: toMoneyNumber(row.initial_balance as number | string | null),
    active: Boolean(row.active ?? true),
    is_default: Boolean(row.is_default),
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export async function loadFinancialAccounts(
  supabase: SupabaseClient,
  workshopId: string
): Promise<FinancialAccount[]> {
  const { data, error } = await supabase
    .from("financial_accounts")
    .select(
      "id, workshop_id, name, type, initial_balance, active, is_default, created_at, updated_at"
    )
    .eq("workshop_id", workshopId)
    .order("is_default", { ascending: false })
    .order("name", { ascending: true });

  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(normalizeAccount);
}

export function defaultAccountId(accounts: FinancialAccount[]) {
  return (
    accounts.find((account) => account.active && account.is_default)?.id ??
    accounts.find((account) => account.active)?.id ??
    ""
  );
}

export async function setDefaultFinancialAccount(
  supabase: SupabaseClient,
  workshopId: string,
  accountId: string
) {
  const { error: clearError } = await supabase
    .from("financial_accounts")
    .update({ is_default: false, updated_at: new Date().toISOString() })
    .eq("workshop_id", workshopId)
    .eq("is_default", true);

  if (clearError) throw new Error(clearError.message);

  const { error } = await supabase
    .from("financial_accounts")
    .update({ is_default: true, updated_at: new Date().toISOString() })
    .eq("id", accountId)
    .eq("workshop_id", workshopId);

  if (error) throw new Error(error.message);
}

export async function saveFinancialAccount(
  supabase: SupabaseClient,
  workshopId: string,
  input: {
    id?: string;
    name: string;
    type: FinancialAccountType;
    initial_balance: number;
    active: boolean;
  }
) {
  const payload = {
    workshop_id: workshopId,
    name: input.name.trim(),
    type: input.type,
    initial_balance: input.initial_balance,
    active: input.active,
    updated_at: new Date().toISOString(),
  };

  if (input.id) {
    const { data, error } = await supabase
      .from("financial_accounts")
      .update(payload)
      .eq("id", input.id)
      .eq("workshop_id", workshopId)
      .select(
        "id, workshop_id, name, type, initial_balance, active, is_default, created_at, updated_at"
      )
      .single();
    if (error || !data) throw new Error(error?.message ?? "Não foi possível salvar a conta.");
    return normalizeAccount(data as Record<string, unknown>);
  }

  const { data, error } = await supabase
    .from("financial_accounts")
    .insert({ ...payload, is_default: false })
    .select(
      "id, workshop_id, name, type, initial_balance, active, is_default, created_at, updated_at"
    )
    .single();
  if (error || !data) throw new Error(error?.message ?? "Não foi possível criar a conta.");
  return normalizeAccount(data as Record<string, unknown>);
}

/**
 * O que depende de uma conta antes de apagá-la.
 *
 * Não é detalhe de implementação: no banco, `financial_transactions.account_id`
 * é `ON DELETE SET NULL`, então apagar a conta **não apaga o lançamento** — ele
 * fica sem conta nenhuma, somem do saldo de qualquer conta e viram um buraco
 * silencioso. Já `financial_transfers` é `ON DELETE RESTRICT`: o banco recusa a
 * exclusão com um erro cru. Por isso a tela pergunta antes, em vez de tentar e
 * ver no que dá.
 */
export async function countAccountUsage(
  supabase: SupabaseClient,
  workshopId: string,
  accountId: string
) {
  const [lancamentos, saidas, entradas] = await Promise.all([
    supabase
      .from("financial_transactions")
      .select("id", { count: "exact", head: true })
      .eq("workshop_id", workshopId)
      .eq("account_id", accountId),
    supabase
      .from("financial_transfers")
      .select("id", { count: "exact", head: true })
      .eq("workshop_id", workshopId)
      .eq("from_account_id", accountId),
    supabase
      .from("financial_transfers")
      .select("id", { count: "exact", head: true })
      .eq("workshop_id", workshopId)
      .eq("to_account_id", accountId),
  ]);

  const erro = lancamentos.error ?? saidas.error ?? entradas.error;
  if (erro) throw new Error(erro.message);

  return {
    transactions: lancamentos.count ?? 0,
    transfers: (saidas.count ?? 0) + (entradas.count ?? 0),
  };
}

/** Leva os lançamentos de uma conta para outra, antes de apagar a primeira. */
export async function moveAccountTransactions(
  supabase: SupabaseClient,
  workshopId: string,
  fromAccountId: string,
  toAccountId: string
) {
  if (fromAccountId === toAccountId) {
    throw new Error("Escolha uma conta diferente para receber os lançamentos.");
  }

  const { error } = await supabase
    .from("financial_transactions")
    .update({ account_id: toAccountId, updated_at: new Date().toISOString() })
    .eq("workshop_id", workshopId)
    .eq("account_id", fromAccountId);

  if (error) throw new Error(error.message);
}

export async function deleteFinancialAccount(
  supabase: SupabaseClient,
  workshopId: string,
  accountId: string
) {
  const { error } = await supabase
    .from("financial_accounts")
    .delete()
    .eq("id", accountId)
    .eq("workshop_id", workshopId);

  if (error) throw new Error(error.message);
}
