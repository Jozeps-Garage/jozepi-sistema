"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

/** Um aviso só para a tela inteira: quando a internet cai, falha tudo junto, e
 *  repetir a frase em cada cartão não ajudava ninguém. */
export function AvisoDeFalha() {
  const router = useRouter();
  const [tentando, iniciar] = useTransition();
  return (
    <div
      role="alert"
      className="card-surface mb-4 flex flex-wrap items-center justify-between gap-3"
    >
      <p className="text-sm text-foreground">
        Não consegui carregar tudo. O que falta aparece com um traço (—).
      </p>
      <Button
        type="button"
        variant="secondary"
        loading={tentando}
        onClick={() => iniciar(() => router.refresh())}
      >
        Tentar de novo
      </Button>
    </div>
  );
}
