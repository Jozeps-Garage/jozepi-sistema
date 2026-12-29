"use client";

import { useState, type ComponentProps } from "react";
import { Eye, EyeSlash } from "@phosphor-icons/react";
import { Input } from "@/components/ui/input";

/** Campo de senha com o olho: no celular, errar uma letra sem ver qual foi
 *  obrigava a digitar tudo de novo. */
export function CampoDeSenha(
  props: Omit<ComponentProps<typeof Input>, "type" | "suffix">
) {
  const [aVista, setAVista] = useState(false);
  const Icone = aVista ? EyeSlash : Eye;
  return (
    <Input
      {...props}
      type={aVista ? "text" : "password"}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      suffix={
        <button
          type="button"
          onClick={() => setAVista((atual) => !atual)}
          aria-label={aVista ? "Esconder senha" : "Mostrar senha"}
          aria-pressed={aVista}
          className="pointer-events-auto -mr-4 flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <Icone size={18} aria-hidden />
        </button>
      }
    />
  );
}
