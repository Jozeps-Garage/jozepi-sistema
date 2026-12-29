"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CaretDown, Check, GearSix, MagnifyingGlass, Plus, Trash } from "@phosphor-icons/react";
import { cn } from "@/lib/utils/cn";

export interface DropdownOption {
  value: string;
  label: string;
  custom?: boolean;
}

interface DropdownProps {
  label?: string;
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  id?: string;
  /** O nome do campo para o leitor de tela, quando ele não aparece escrito. */
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** "top" põe a ação como primeira linha, destacada — o atalho de cadastrar. */
  actionPlacement?: "top" | "bottom";
  /** Link discreto no rodapé do menu, para mexer na própria lista. */
  footerLabel?: string;
  onFooterAction?: () => void;
  createPlaceholder?: string;
  /** Devolve uma mensagem para barrar a criação; nada (ou promessa) se deu certo. */
  onCreateOption?: (label: string) => string | void | Promise<string | void>;
  onDeleteOption?: (value: string) => void;
  /** Omitido, liga sozinho em lista longa. Passe true/false para forçar. */
  searchable?: boolean;
  searchPlaceholder?: string;
  compact?: boolean;
}

const DROPDOWN_EXIT_MS = 160;
/** Daqui para cima rolar a lista custa mais que digitar. Abaixo disso a
 *  caixa de busca seria mais estorvo que ajuda (status tem seis opções). */
const DROPDOWN_SEARCH_THRESHOLD = 6;
const DROPDOWN_ICON_WEIGHT = "light" as const;

export function Dropdown({
  label,
  value,
  options,
  onChange,
  placeholder = "Selecione uma opção",
  id,
  ariaLabel,
  disabled = false,
  className,
  actionLabel,
  onAction,
  actionPlacement = "bottom",
  footerLabel,
  onFooterAction,
  createPlaceholder = "Digite o nome",
  onCreateOption,
  onDeleteOption,
  searchable,
  searchPlaceholder = "Buscar...",
  compact = false,
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createValue, setCreateValue] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [creatingBusy, setCreatingBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const closeTimeoutRef = useRef<number | null>(null);
  const inputId = id ?? label?.toLowerCase().replace(/\s/g, "-") ?? "dropdown";
  const selectedOption = options.find((option) => option.value === value);
  const canSearch = searchable ?? options.length > DROPDOWN_SEARCH_THRESHOLD;

  const visibleOptions = useMemo(() => {
    if (!canSearch || !searchQuery.trim()) return options;
    const query = searchQuery.trim().toLowerCase();
    return options.filter((option) => option.label.toLowerCase().includes(query));
  }, [options, canSearch, searchQuery]);

  function clearCloseTimeout() {
    if (closeTimeoutRef.current) {
      window.clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  }

  function openDropdown() {
    clearCloseTimeout();
    setClosing(false);
    setOpen(true);
  }

  function closeDropdown() {
    if (!open) return;

    clearCloseTimeout();
    setClosing(true);
    closeTimeoutRef.current = window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
      setCreating(false);
      setCreateValue("");
      setCreateError(null);
      setSearchQuery("");
      closeTimeoutRef.current = null;
    }, DROPDOWN_EXIT_MS);
  }

  function toggleDropdown() {
    if (open && !closing) {
      closeDropdown();
      return;
    }

    openDropdown();
  }

  function selectOption(nextValue: string) {
    onChange(nextValue);
    closeDropdown();
  }

  function startCreating() {
    setCreating(true);
    setCreateError(null);
    setCreateValue("");
  }

  function cancelCreating() {
    setCreating(false);
    setCreateError(null);
    setCreateValue("");
    setCreatingBusy(false);
  }

  async function submitCreatedOption() {
    if (!onCreateOption || creatingBusy) return;

    const label = createValue.trim();
    if (!label) {
      setCreateError("Digite o nome.");
      return;
    }

    setCreatingBusy(true);
    try {
      const error = await onCreateOption(label);
      if (error) {
        setCreateError(error);
        return;
      }
      cancelCreating();
      // Criou: a escolha já foi feita, não faz sentido continuar na lista.
      closeDropdown();
    } finally {
      setCreatingBusy(false);
    }
  }

  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current) {
        window.clearTimeout(closeTimeoutRef.current);
      }
    };
  }, []);

  const atTop = actionPlacement === "top";
  const hasAction = Boolean(actionLabel && (onAction || onCreateOption));

  /**
   * O atalho de cadastrar. No topo vai destacado, com recorte pontilhado, como
   * primeira linha da lista; embaixo fica discreto, no rodapé do menu. Quando
   * é criação no próprio dropdown, vira o campo de nome no mesmo lugar.
   */
  const actionNode =
    creating && onCreateOption ? (
      <div className={cn("shrink-0", atTop ? "mb-2" : "mt-1")}>
        <div className="flex items-center gap-1 rounded-md border border-border bg-input pr-1">
          <input
            value={createValue}
            onChange={(event) => {
              setCreateValue(event.target.value);
              setCreateError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                event.stopPropagation();
                void submitCreatedOption();
              }
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                cancelCreating();
              }
            }}
            autoFocus
            disabled={creatingBusy}
            placeholder={createPlaceholder}
            className="min-w-0 flex-1 bg-transparent px-3 py-2 text-base text-foreground placeholder:text-muted/60 focus:outline-none disabled:opacity-60 sm:text-sm"
          />
          <button
            type="button"
            onClick={() => void submitCreatedOption()}
            disabled={creatingBusy}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-emerald-600 transition-colors hover:bg-emerald-600/10 disabled:opacity-60"
            aria-label="Salvar"
            title="Salvar"
          >
            {creatingBusy ? (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <Check size={14} weight={DROPDOWN_ICON_WEIGHT} aria-hidden />
            )}
          </button>
        </div>
        {createError && (
          <p className="mt-1.5 px-1 text-xs font-medium text-danger">{createError}</p>
        )}
      </div>
    ) : hasAction ? (
      <button
        type="button"
        onClick={() => {
          if (onCreateOption) {
            startCreating();
            return;
          }

          onAction?.();
          closeDropdown();
        }}
        className={cn(
          "flex w-full shrink-0 items-center gap-2 rounded-md text-left text-sm font-semibold transition-colors duration-200",
          atTop
            ? "mb-2 min-h-11 border border-dashed border-success/50 bg-success/5 px-3 py-3 text-success hover:border-success hover:bg-success/10 sm:min-h-0 sm:py-2.5"
            : "mt-1 px-3 py-2 text-muted hover:bg-background hover:text-foreground"
        )}
      >
        <Plus size={atTop ? 16 : 14} weight={DROPDOWN_ICON_WEIGHT} aria-hidden />
        {actionLabel}
      </button>
    ) : null;

  return (
    // `gap` e não `space-y`: o <style> do fim contava como irmão e deixava uma
    // sobra embaixo do botão, que saía desalinhado do campo ao lado.
    <div className={cn("relative flex flex-col", compact ? "gap-1" : "gap-1.5", className)}>
      {label?.trim() ? (
        <label htmlFor={inputId} className="label-caps">
          {label}
        </label>
      ) : null}
      <button
        id={inputId}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-label={
          ariaLabel ? `${ariaLabel}: ${selectedOption?.label ?? placeholder}` : undefined
        }
        aria-expanded={open && !closing}
        onClick={toggleDropdown}
        className={cn(
          "flex w-full items-center justify-between gap-3 rounded-md border border-border bg-input text-left text-foreground transition-colors duration-300 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:cursor-not-allowed disabled:opacity-50",
          compact
            ? "min-h-10 px-3 py-2 text-sm"
            : "min-h-11 px-4 py-3 text-base sm:min-h-0 sm:py-2.5 sm:text-sm"
        )}
      >
        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            selectedOption ? "font-medium" : "text-muted/70"
          )}
        >
          {selectedOption?.label ?? placeholder}
        </span>
        <CaretDown
          size={16}
          weight={DROPDOWN_ICON_WEIGHT}
          className={cn(
            "shrink-0 text-muted transition-transform duration-200"
          )}
          aria-hidden
        />
      </button>

      {open && !disabled && (
        <div
          className={cn(
            "absolute left-0 right-0 top-full z-40 mt-2 flex max-h-64 flex-col overflow-hidden rounded-lg border border-border bg-card p-2 shadow-card-hover",
            closing ? "dropdown-menu-exit" : "dropdown-menu-enter"
          )}
        >
          {canSearch && (
            <div className="relative mb-2 shrink-0">
              <MagnifyingGlass
                size={15}
                weight={DROPDOWN_ICON_WEIGHT}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={searchPlaceholder}
                autoFocus
                className="w-full rounded-md border border-border bg-input py-2 pl-9 pr-3 text-base text-foreground placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 sm:text-sm"
              />
            </div>
          )}
          {actionPlacement === "top" && actionNode}
          <div role="listbox" aria-labelledby={inputId} className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {canSearch && visibleOptions.length === 0 && (
              <p className="px-3 py-2 text-sm text-muted">Nenhum resultado encontrado.</p>
            )}
            {visibleOptions.map((option) => {
              const selected = option.value === value;
              const canDelete = Boolean(option.custom && onDeleteOption);

              return (
                <div
                  key={option.value}
                  className={cn(
                    "group flex items-center rounded-md transition-colors duration-300",
                    selected ? "bg-premium/10" : "hover:bg-background"
                  )}
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => selectOption(option.value)}
                    className={cn(
                      "min-h-11 min-w-0 flex-1 px-3 py-3 text-left text-base font-semibold transition-colors sm:min-h-0 sm:py-2.5 sm:text-sm",
                      selected ? "text-premium-ink" : "text-foreground"
                    )}
                  >
                    {option.label}
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onDeleteOption?.(option.value);
                      }}
                      className="mr-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted opacity-100 transition-all duration-200 hover:bg-danger/10 hover:text-danger sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
                      aria-label={`Excluir ${option.label}`}
                      title={`Excluir ${option.label}`}
                    >
                      <Trash size={14} weight={DROPDOWN_ICON_WEIGHT} aria-hidden />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {actionPlacement === "bottom" && actionNode}
          {footerLabel && onFooterAction && !creating && (
            <button
              type="button"
              onClick={() => {
                onFooterAction();
                closeDropdown();
              }}
              className="mt-1 flex w-full shrink-0 items-center gap-2 rounded-md border-t border-border px-3 pb-2 pt-2.5 text-left text-xs font-semibold text-muted transition-colors duration-200 hover:text-foreground"
            >
              <GearSix size={14} weight={DROPDOWN_ICON_WEIGHT} aria-hidden />
              {footerLabel}
            </button>
          )}
        </div>
      )}
      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          .dropdown-menu-enter {
            animation: dropdown-menu-enter 180ms ease-out both;
            transform-origin: top center;
          }

          .dropdown-menu-exit {
            animation: dropdown-menu-exit ${DROPDOWN_EXIT_MS}ms ease-in both;
            pointer-events: none;
            transform-origin: top center;
          }
        }

        @keyframes dropdown-menu-enter {
          from {
            opacity: 0;
            transform: translateY(-6px) scale(0.98);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @keyframes dropdown-menu-exit {
          from {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
          to {
            opacity: 0;
            transform: translateY(-6px) scale(0.98);
          }
        }
      `}</style>
    </div>
  );
}
