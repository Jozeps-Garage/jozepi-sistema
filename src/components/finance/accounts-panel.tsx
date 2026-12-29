"use client";

import { useState } from "react";
import { ArrowLeft, PencilSimple, Plus, Star, Trash } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import {
  FINANCIAL_ACCOUNT_TYPE_LABEL,
  type FinancialAccount,
  type FinancialAccountType,
} from "@/lib/finance/types";
import { defaultAccountId } from "@/lib/finance/accounts";
import { formatCurrency } from "@/lib/utils/format";
import { formatMoneyInput } from "@/lib/utils/money";

type PeriodFilter = "all" | "today" | "week" | "month" | "custom";

const PERIOD_OPTIONS = [
  { value: "all", label: "Todos" },
  { value: "today", label: "Hoje" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mês" },
  { value: "custom", label: "Personalizado" },
];

const ACCOUNT_TYPE_OPTIONS = (
  Object.entries(FINANCIAL_ACCOUNT_TYPE_LABEL) as [FinancialAccountType, string][]
).map(([value, label]) => ({ value, label }));

const ICON_WEIGHT = "light" as const;

export interface AccountStatementLine {
  id: string;
  date: string;
  description: string;
  amount: number;
  kind: "receita" | "despesa" | "transfer_in" | "transfer_out";
  /** Falso enquanto o valor não entrou nem saiu: fica fora do saldo da conta. */
  settled: boolean;
  /** "Pendente", "Parcial" ou "Vencido" — só nas linhas que ainda não moveram. */
  statusLabel?: string;
  overdue?: boolean;
}

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function inPeriod(date: string, period: PeriodFilter, customStart: string, customEnd: string) {
  if (period === "all") return true;
  const today = dateKey(new Date());
  if (period === "today") return date === today;
  if (period === "custom") {
    return (!customStart || date >= customStart) && (!customEnd || date <= customEnd);
  }
  const now = new Date();
  if (period === "month") {
    const prefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    return date.startsWith(prefix);
  }
  const start = new Date(now);
  const day = start.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  start.setDate(start.getDate() + mondayOffset);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return date >= dateKey(start) && date <= dateKey(end);
}

/**
 * As contas e o extrato de cada uma. Mora no topo da página de Caixa: é a
 * composição do saldo de onde a projeção logo abaixo parte. `selectedId` fica
 * com o pai porque, ao abrir o extrato de uma conta, a projeção sai da tela.
 */
export function AccountsPanel({
  accounts,
  balances,
  statementLines,
  selectedId,
  onSelectAccount,
  onSaveAccount,
  onSetDefault,
  onToggleActive,
  onOpenTransfer,
  onCountUsage,
  onDeleteAccount,
}: {
  accounts: FinancialAccount[];
  balances: Record<string, number>;
  statementLines: (accountId: string) => AccountStatementLine[];
  selectedId: string | null;
  onSelectAccount: (accountId: string | null) => void;
  onSaveAccount: (input: {
    id?: string;
    name: string;
    type: FinancialAccountType;
    initialBalance: string;
  }) => Promise<void>;
  onSetDefault: (accountId: string) => Promise<void>;
  onToggleActive: (account: FinancialAccount) => Promise<void>;
  onOpenTransfer: () => void;
  onCountUsage: (accountId: string) => Promise<{
    transactions: number;
    transfers: number;
  }>;
  onDeleteAccount: (
    accountId: string,
    moveToAccountId: string | null
  ) => Promise<void>;
}) {
  // Quem realmente recebe um lançamento sem conta escolhida: a padrão, se
  // estiver ativa, senão a primeira ativa. Mesma regra do resto do financeiro.
  const contaPadraoEfetiva = defaultAccountId(accounts);
  // Padrão guardada numa conta desativada: nada quebra, mas o lançamento vai
  // para outro lugar e em lugar nenhum isso era dito.
  const padraoGuardadaInativa = accounts.find(
    (account) => account.is_default && !account.active
  );

  /** A conta que está para ser apagada, com o que depende dela. */
  const [exclusao, setExclusao] = useState<{
    account: FinancialAccount;
    usage: { transactions: number; transfers: number } | null;
    destino: string;
    erro: string | null;
    apagando: boolean;
  } | null>(null);

  async function abrirExclusao(account: FinancialAccount) {
    setExclusao({ account, usage: null, destino: "", erro: null, apagando: false });
    try {
      const usage = await onCountUsage(account.id);
      setExclusao((atual) =>
        atual && atual.account.id === account.id ? { ...atual, usage } : atual
      );
    } catch (erro) {
      setExclusao((atual) =>
        atual && atual.account.id === account.id
          ? {
              ...atual,
              erro:
                erro instanceof Error
                  ? erro.message
                  : "Não foi possível conferir o que depende desta conta.",
            }
          : atual
      );
    }
  }

  async function confirmarExclusao() {
    if (!exclusao || !exclusao.usage) return;
    const precisaMover = exclusao.usage.transactions > 0;
    if (precisaMover && !exclusao.destino) {
      setExclusao({ ...exclusao, erro: "Escolha para onde vão os lançamentos." });
      return;
    }

    setExclusao({ ...exclusao, erro: null, apagando: true });
    try {
      await onDeleteAccount(
        exclusao.account.id,
        precisaMover ? exclusao.destino : null
      );
      setExclusao(null);
    } catch (erro) {
      setExclusao((atual) =>
        atual
          ? {
              ...atual,
              apagando: false,
              erro:
                erro instanceof Error
                  ? erro.message
                  : "Não foi possível excluir a conta.",
            }
          : atual
      );
    }
  }

  const [showForm, setShowForm] = useState(false);
  /** Preenchido: editando essa conta. Vazio: cadastrando uma nova. */
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<FinancialAccountType>("dinheiro");
  const [initialBalance, setInitialBalance] = useState("0,00");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [period, setPeriod] = useState<PeriodFilter>("month");
  const [customStart, setCustomStart] = useState(dateKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [customEnd, setCustomEnd] = useState(dateKey(new Date()));

  const activeTotal = accounts
    .filter((account) => account.active)
    .reduce((sum, account) => sum + (balances[account.id] ?? 0), 0);

  const selected = accounts.find((account) => account.id === selectedId) ?? null;
  const lines = selected
    ? statementLines(selected.id).filter((line) =>
        inPeriod(line.date, period, customStart, customEnd)
      )
    : [];
  // O que moveu é o que compõe o saldo mostrado acima; o resto é previsão.
  const movedTotal = lines.reduce(
    (sum, line) => (line.settled ? sum + line.amount : sum),
    0
  );
  const forecastTotal = lines.reduce(
    (sum, line) => (line.settled ? sum : sum + line.amount),
    0
  );

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setFormError(null);
  }

  function startCreating() {
    setEditingId(null);
    setName("");
    setType("dinheiro");
    setInitialBalance("0,00");
    setFormError(null);
    setShowForm(true);
  }

  function startEditing(account: FinancialAccount) {
    setEditingId(account.id);
    setName(account.name);
    setType(account.type);
    setInitialBalance(formatMoneyInput(account.initial_balance));
    setFormError(null);
    setShowForm(true);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setFormError("Informe o nome da conta.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await onSaveAccount({
        id: editingId ?? undefined,
        name,
        type,
        initialBalance,
      });
      closeForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Erro ao salvar conta.");
    } finally {
      setSaving(false);
    }
  }

  if (selected) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onSelectAccount(null)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-foreground"
        >
          <ArrowLeft size={16} weight={ICON_WEIGHT} aria-hidden />
          Todas as contas
        </button>
        <div className="rounded-lg border border-border bg-card p-5 shadow-card">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="label-caps text-muted">{selected.name}</p>
              <p className="mt-1 currency-display text-foreground">
                {formatCurrency(balances[selected.id] ?? 0)}
              </p>
              <p className="mt-1 text-xs text-muted">
                {FINANCIAL_ACCOUNT_TYPE_LABEL[selected.type]}
                {selected.is_default ? " · Conta padrão" : ""}
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Só o que já entrou ou saiu desta conta.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                onSelectAccount(null);
                startEditing(selected);
              }}
              className="shrink-0"
            >
              <PencilSimple size={16} weight={ICON_WEIGHT} aria-hidden />
              Editar
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Dropdown
            label="Período"
            value={period}
            options={PERIOD_OPTIONS}
            onChange={(value) => setPeriod(value as PeriodFilter)}
            className="min-w-[11rem]"
          />
          {period === "custom" && (
            <>
              <Input
                label="De"
                type="date"
                value={customStart}
                onChange={(event) => setCustomStart(event.target.value)}
              />
              <Input
                label="Até"
                type="date"
                value={customEnd}
                onChange={(event) => setCustomEnd(event.target.value)}
              />
            </>
          )}
        </div>
        <div className="overflow-hidden rounded-lg border border-border bg-card shadow-card">
          {lines.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted">
              Nenhum movimento neste período.
            </p>
          ) : (
            <>
              <ul className="divide-y divide-border">
                {lines.map((line) => (
                  <li
                    key={line.id}
                    className={`flex items-center justify-between gap-3 px-4 py-3 ${
                      line.overdue ? "bg-danger/5" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-semibold ${
                          line.settled ? "text-foreground" : "text-muted"
                        }`}
                      >
                        {line.description}
                        {line.statusLabel ? (
                          <span
                            className={`ml-2 rounded-full px-2 py-0.5 text-[12px] font-bold ${
                              line.overdue
                                ? "bg-danger/10 text-danger"
                                : "bg-foreground/5 text-muted"
                            }`}
                          >
                            {line.statusLabel}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted">
                        {line.date.slice(8, 10)}/{line.date.slice(5, 7)}/{line.date.slice(0, 4)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-sm font-bold tabular-nums ${
                        !line.settled
                          ? "text-muted"
                          : line.amount >= 0
                            ? "text-success"
                            : "text-danger"
                      }`}
                    >
                      {line.amount >= 0 ? "+" : ""}
                      {formatCurrency(line.amount)}
                    </span>
                  </li>
                ))}
              </ul>
              {/* Fecha a conferência: o de cima é o que mexeu no saldo, o de
                  baixo é o que ainda não mexeu. */}
              <div className="border-t border-border bg-background/40 px-4 py-3">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-semibold text-muted">Movimentado no período</span>
                  <span className="font-bold tabular-nums text-foreground">
                    {movedTotal >= 0 ? "+" : ""}
                    {formatCurrency(movedTotal)}
                  </span>
                </div>
                {forecastTotal !== 0 && (
                  <div className="mt-1.5 flex items-center justify-between gap-3 text-xs">
                    <span className="font-semibold text-muted">Ainda não movimentado</span>
                    <span className="font-bold tabular-nums text-muted">
                      {forecastTotal >= 0 ? "+" : ""}
                      {formatCurrency(forecastTotal)}
                    </span>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="section-title">Caixa</h2>
          <p className="mt-1 hidden text-sm text-muted sm:block">
            Saldo das contas, extrato e projeção do que está por vir.
            Transferências não entram no DRE.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={onOpenTransfer}
            className="min-h-10 px-3 py-2 text-sm sm:px-4"
          >
            Transferir
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={startCreating}
            className="min-h-10 px-3 py-2 text-sm sm:px-4"
          >
            <Plus size={16} weight={ICON_WEIGHT} aria-hidden />
            Nova conta
          </Button>
        </div>
      </div>

      <div className="card-surface">
        <p className="label-caps text-muted">Saldo total</p>
        <p className="mt-1 currency-display text-foreground">{formatCurrency(activeTotal)}</p>
        <p className="mt-1 text-xs text-muted">Soma das contas ativas</p>
        {padraoGuardadaInativa && (
          <p className="mt-3 rounded-md border border-premium/30 bg-premium/5 px-3 py-2 text-xs text-foreground">
            <strong className="font-semibold">{padraoGuardadaInativa.name}</strong>{" "}
            está marcada como conta padrão, mas foi desativada: o saldo dela fica
            de fora da soma acima e o que não tem conta escolhida vai para a
            primeira conta ativa. Reative-a ou aponte a estrela para outra conta.
          </p>
        )}
      </div>

      {showForm && (
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="finance-manual-form-enter rounded-lg border border-border bg-card p-4 shadow-card sm:p-5"
        >
          <h3 className="mb-4 text-sm font-semibold text-foreground">
            {editingId ? "Editar conta" : "Nova conta"}
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Input
              label="Nome"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex.: InfinitePay"
            />
            <Dropdown
              label="Tipo"
              value={type}
              options={ACCOUNT_TYPE_OPTIONS}
              onChange={(value) => setType(value as FinancialAccountType)}
            />
            <Input
              label="Saldo inicial"
              prefix="R$"
              value={initialBalance}
              onChange={(event) => setInitialBalance(event.target.value)}
            />
          </div>
          {editingId && (
            <p className="mt-3 text-xs text-muted">
              Mexer no saldo inicial recalcula o saldo atual desta conta.
            </p>
          )}
          {formError && <p className="mt-3 text-sm text-danger">{formError}</p>}
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={closeForm}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editingId ? "Salvar alterações" : "Salvar conta"}
            </Button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-[0.875rem] border border-border/65 bg-card shadow-card">
        {accounts.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted">
            Nenhuma conta cadastrada. Aplique a migration 030_financial_accounts.sql.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {accounts.map((account) => (
              // Estreito: nome e saldo em cima, tipo e ações embaixo. Largo: tudo
              // na mesma linha. O botão do nome se estica por baixo da linha
              // inteira, então tocar em qualquer lugar abre o extrato.
              <li
                key={account.id}
                className="relative items-center gap-x-3 px-4 py-2.5 transition-colors hover:bg-background/70 sm:grid sm:grid-cols-[minmax(0,1fr)_auto_auto]"
              >
                <div className="flex items-baseline justify-between gap-3 sm:contents">
                <button
                  type="button"
                  onClick={() => onSelectAccount(account.id)}
                  className="min-w-0 text-left after:absolute after:inset-0"
                >
                  <p className="truncate text-sm font-semibold text-foreground">
                    {account.name}
                    {/* O selo segue quem recebe lançamento de verdade, não a
                        coluna is_default. Uma conta inativa marcada como padrão
                        é ignorada no lançamento, e o selo nela escondia qual
                        conta estava mesmo recebendo. */}
                    {account.id === contaPadraoEfetiva ? (
                      <span className="ml-2 rounded-full bg-premium/15 px-2 py-0.5 text-[12px] font-bold text-premium-ink">
                        Padrão
                      </span>
                    ) : null}
                    {!account.active ? (
                      <span className="ml-2 text-[12px] font-semibold text-muted">Inativa</span>
                    ) : null}
                  </p>
                </button>
                <p className="shrink-0 text-right text-sm font-semibold tabular-nums text-foreground sm:col-start-2 sm:row-span-2 sm:row-start-1">
                  {formatCurrency(balances[account.id] ?? 0)}
                </p>
                </div>
                <div className="flex items-center justify-between gap-3 sm:contents">
                <p className="text-xs text-muted sm:col-start-1 sm:row-start-2">
                  {FINANCIAL_ACCOUNT_TYPE_LABEL[account.type]}
                </p>
                <div className="relative -mr-2 flex items-center justify-end gap-1 sm:col-start-3 sm:row-span-2 sm:row-start-1 sm:min-w-52">
                    {!account.is_default && account.active && (
                      <button
                        type="button"
                        onClick={() => void onSetDefault(account.id)}
                        className="rounded-lg p-2 text-muted transition-colors hover:bg-background hover:text-premium-ink"
                        title="Definir como conta padrão"
                        aria-label={`Definir ${account.name} como conta padrão`}
                      >
                        <Star size={16} weight={ICON_WEIGHT} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startEditing(account)}
                      className="rounded-lg p-2 text-muted transition-colors hover:bg-background hover:text-foreground"
                      title={`Editar ${account.name}`}
                      aria-label={`Editar ${account.name}`}
                    >
                      <PencilSimple size={16} weight={ICON_WEIGHT} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void abrirExclusao(account)}
                      className="rounded-lg p-2 text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                      title={`Excluir ${account.name}`}
                      aria-label={`Excluir ${account.name}`}
                    >
                      <Trash size={16} weight={ICON_WEIGHT} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onToggleActive(account)}
                      className="min-w-[4.75rem] rounded-lg px-2 py-2 text-xs font-medium text-muted transition-colors hover:bg-background hover:text-foreground"
                    >
                      {account.active ? "Desativar" : "Ativar"}
                    </button>
                </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {exclusao && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Excluir ${exclusao.account.name}`}
            className="w-full max-w-md rounded-lg border border-border bg-card p-5 shadow-2xl"
          >
            <h3 className="text-sm font-semibold text-foreground">
              Excluir {exclusao.account.name}
            </h3>

            {!exclusao.usage && !exclusao.erro && (
              <p className="mt-3 text-sm text-muted">
                Conferindo o que depende desta conta...
              </p>
            )}

            {exclusao.usage && exclusao.usage.transfers > 0 && (
              <p className="mt-3 rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-foreground">
                Esta conta aparece em{" "}
                <strong className="font-semibold">
                  {exclusao.usage.transfers}{" "}
                  {exclusao.usage.transfers === 1
                    ? "transferência"
                    : "transferências"}
                </strong>
                . Apagá-la deixaria esse histórico sem uma das pontas, então
                não dá para excluir. Desative a conta: ela some da soma do saldo
                e das escolhas, e o histórico fica de pé.
              </p>
            )}

            {exclusao.usage &&
              exclusao.usage.transfers === 0 &&
              exclusao.usage.transactions > 0 && (
                <>
                  <p className="mt-3 text-sm text-foreground">
                    Tem{" "}
                    <strong className="font-semibold">
                      {exclusao.usage.transactions}{" "}
                      {exclusao.usage.transactions === 1
                        ? "lançamento"
                        : "lançamentos"}
                    </strong>{" "}
                    nesta conta. Eles não serão apagados: escolha para qual
                    conta vão antes de excluir.
                  </p>
                  <label className="mt-4 block text-xs font-semibold text-muted">
                    Mover os lançamentos para
                    <select
                      value={exclusao.destino}
                      onChange={(event) =>
                        setExclusao({ ...exclusao, destino: event.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-border bg-input px-3 py-2 text-sm font-normal normal-case tracking-normal text-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                    >
                      <option value="">Escolha uma conta...</option>
                      {accounts
                        .filter((item) => item.id !== exclusao.account.id)
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                            {item.active ? "" : " (inativa)"}
                          </option>
                        ))}
                    </select>
                  </label>
                </>
              )}

            {exclusao.usage &&
              exclusao.usage.transfers === 0 &&
              exclusao.usage.transactions === 0 && (
                <p className="mt-3 text-sm text-foreground">
                  Nenhum lançamento depende desta conta. Pode excluir sem perder
                  nada.
                </p>
              )}

            {exclusao.erro && (
              <p className="mt-3 text-sm text-danger">{exclusao.erro}</p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setExclusao(null)}
                disabled={exclusao.apagando}
              >
                Cancelar
              </Button>
              {exclusao.usage && exclusao.usage.transfers === 0 && (
                <Button
                  type="button"
                  onClick={() => void confirmarExclusao()}
                  disabled={exclusao.apagando}
                  loading={exclusao.apagando}
                  className="bg-danger text-white hover:opacity-90"
                >
                  Excluir conta
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
