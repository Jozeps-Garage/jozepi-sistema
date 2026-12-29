"use client";

import { useEffect } from "react";

let lockCount = 0;
let safetyBound = false;
/** Onde a página estava quando a trava entrou, para devolver no mesmo ponto. */
let scrollTravado = 0;
/** Se o corpo está realmente preso agora — as rotinas de segurança abaixo
 *  também chamam clearOverflow, e sem isto elas rolariam a página para o topo
 *  mesmo sem nunca ter havido trava. */
let travaAplicada = false;

function isBrowser() {
  return typeof document !== "undefined";
}

function clearOverflow() {
  if (!isBrowser()) return;
  document.documentElement.style.overflow = "";
  document.body.style.overflow = "";
  document.body.style.position = "";
  document.body.style.top = "";
  document.body.style.left = "";
  document.body.style.right = "";
  document.body.style.width = "";

  if (travaAplicada) {
    travaAplicada = false;
    // Soltar o position:fixed devolve a página ao topo; isto recoloca onde
    // estava, no mesmo quadro, para não aparecer um salto.
    window.scrollTo(0, scrollTravado);
  }
}

/**
 * Prende a página atrás do diálogo.
 *
 * `overflow: hidden` sozinho resolve no computador, mas **o Safari do iPhone
 * o ignora**: a página de trás continua rolando sob a folha aberta e, ao
 * fechar, você volta num ponto diferente de onde estava. O que ele respeita é
 * `position: fixed` no corpo — e aí o topo negativo é o que segura a página
 * parada onde o dedo a deixou, já que corpo fixo volta ao começo.
 */
function applyOverflowLock() {
  if (!isBrowser()) return;
  scrollTravado = window.scrollY;
  travaAplicada = true;

  document.documentElement.style.overflow = "hidden";
  document.body.style.overflow = "hidden";
  document.body.style.position = "fixed";
  document.body.style.top = `-${scrollTravado}px`;
  document.body.style.left = "0";
  document.body.style.right = "0";
  document.body.style.width = "100%";
}

/**
 * Quem precisa sumir enquanto há um diálogo aberto.
 *
 * O botão flutuante é o caso: as folhas são de vidro translúcido, então ele
 * aparecia **através** do painel, pousado em cima dos campos do formulário.
 * A contagem de travas já sabe quando há algo aberto; só faltava contar.
 */
const ouvintesDaTrava = new Set<(travado: boolean) => void>();

/** Formulários abertos na própria página: não travam a rolagem, mas também
 *  não podem ter o botão flutuante por cima dos campos. */
let ocultacoes = 0;

function avisarOuvintes() {
  const travado = temAlgoAberto();
  ouvintesDaTrava.forEach((ouvinte) => ouvinte(travado));
}

export function subscribeBodyScrollLock(ouvinte: (travado: boolean) => void) {
  ouvintesDaTrava.add(ouvinte);
  return () => {
    ouvintesDaTrava.delete(ouvinte);
  };
}

/** Há algo aberto que pede o botão flutuante fora do caminho. */
export function temAlgoAberto() {
  return lockCount > 0 || ocultacoes > 0;
}

export function forceUnlockBodyScrollIfIdle() {
  if (lockCount > 0) return;
  clearOverflow();
}

function bindSafetyListeners() {
  if (safetyBound || typeof window === "undefined") return;
  safetyBound = true;

  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    lockCount = 0;
    // Voltando do cache do navegador, a posição guardada é de outra vida:
    // solta o corpo sem tentar recolocar a rolagem.
    travaAplicada = false;
    clearOverflow();
    avisarOuvintes();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      forceUnlockBodyScrollIfIdle();
    }
  });
}

export function lockBodyScroll() {
  bindSafetyListeners();
  if (lockCount === 0) applyOverflowLock();
  lockCount += 1;
  avisarOuvintes();

  return () => {
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0) clearOverflow();
    avisarOuvintes();
  };
}

export function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    bindSafetyListeners();
    if (!active) return;
    return lockBodyScroll();
  }, [active]);
}

/** Esconde o botão flutuante sem prender a página. */
export function useOcultarBotaoFlutuante(ativo: boolean) {
  useEffect(() => {
    if (!ativo) return;
    ocultacoes += 1;
    avisarOuvintes();
    return () => {
      ocultacoes = Math.max(0, ocultacoes - 1);
      avisarOuvintes();
    };
  }, [ativo]);
}

export function BodyScrollLockGuard() {
  useEffect(() => {
    bindSafetyListeners();
    forceUnlockBodyScrollIfIdle();
  }, []);

  return null;
}
