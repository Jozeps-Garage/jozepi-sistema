"use client";

import { useEffect } from "react";
import { X } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { useBodyScrollLock } from "@/lib/utils/body-scroll-lock";
import { cn } from "@/lib/utils/cn";

/**
 * Formulário numa janela: título e botões ficam parados, só os campos rolam, e
 * o erro aparece ao lado do botão que o causou.
 */
export function Janela({
  titulo,
  descricao,
  erro,
  salvando = false,
  rotuloDeSalvar,
  larga = false,
  onClose,
  onSubmit,
  children,
}: {
  titulo: string;
  descricao?: React.ReactNode;
  erro?: string | null;
  salvando?: boolean;
  rotuloDeSalvar: string;
  larga?: boolean;
  onClose: () => void;
  onSubmit: () => void;
  children: React.ReactNode;
}) {
  useBodyScrollLock(true);

  useEffect(() => {
    function aoTeclar(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      // Com uma lista ou uma confirmação aberta por cima, o Esc é dela.
      const porCima =
        document.querySelector('[role="listbox"]') ||
        document.querySelectorAll('[role="dialog"][aria-modal="true"]').length > 1;
      if (!porCima) onClose();
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4">
      <div
        className="absolute inset-0 bg-foreground/25 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!salvando) onSubmit();
        }}
        autoComplete="off"
        noValidate
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className={cn(
          "relative z-10 flex max-h-[92dvh] w-full flex-col rounded-[0.875rem] border border-border/65 bg-card shadow-2xl",
          larga ? "max-w-2xl" : "max-w-lg"
        )}
      >
        <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
          <div className="min-w-0 pt-2">
            <h2 className="text-lg font-semibold leading-tight text-foreground">
              {titulo}
            </h2>
            {descricao && <p className="mt-1 text-sm text-muted">{descricao}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:text-foreground"
            aria-label="Fechar"
          >
            <X size={18} weight="light" aria-hidden />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 pt-1">
          {children}
        </div>

        <div className="border-t border-border/70 px-5 py-3">
          {erro && (
            <p role="alert" className="mb-2 text-sm text-danger">
              {erro}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={salvando}>
              {rotuloDeSalvar}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
