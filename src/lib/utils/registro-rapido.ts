"use client";

import { useEffect } from "react";

const REGISTRO_RAPIDO = "jozepi:registro-rapido";

/**
 * O botão "+" vive fora das páginas, então a que está aberta não sabia do que
 * ele acabou de salvar: o cliente novo só aparecia na lista depois de
 * recarregar, e dava vontade de cadastrar de novo.
 */
export function avisarRegistroRapido() {
  window.dispatchEvent(new Event(REGISTRO_RAPIDO));
}

/** Relê a página quando algo foi salvo pelo botão "+". */
export function useAoRegistrarRapido(reler: () => unknown) {
  useEffect(() => {
    const ouvir = () => void reler();
    window.addEventListener(REGISTRO_RAPIDO, ouvir);
    return () => window.removeEventListener(REGISTRO_RAPIDO, ouvir);
  }, [reler]);
}
