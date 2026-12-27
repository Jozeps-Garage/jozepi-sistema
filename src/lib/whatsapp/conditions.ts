/**
 * As condições de envio de um fluxo de WhatsApp.
 *
 * `whatsapp_flows.conditions` existe desde a migration 025 e o envio já a
 * consulta, através de `whatsapp_conditions_match()`. Nunca houve tela para
 * ela. Hoje a função entende três chaves: `valor_minimo`, `categorias` e
 * `dias_semana`.
 *
 * A tela edita só `valor_minimo`. O resto é preservado de propósito: a função
 * do banco **derruba o fluxo quando encontra chave que não conhece**, então
 * apagar uma sem querer mudaria em silêncio quem recebe mensagem — e para
 * pior, porque o fluxo simplesmente pararia de enviar.
 */

export const CHAVE_VALOR = "valor_minimo";

export type Condicoes = Record<string, unknown>;

/**
 * O corte em reais, ou null quando não há.
 *
 * Aceita número e string porque JSONB volta do PostgREST de um jeito ou de
 * outro conforme como foi gravado. Zero e negativo contam como "sem corte":
 * o banco guardaria, mas não filtraria nada.
 */
export function valorMinimoDe(conditions: Condicoes | null | undefined): number | null {
  const bruto = conditions?.[CHAVE_VALOR];
  const n = typeof bruto === "string" ? Number(bruto) : bruto;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;
}

/** As chaves que esta tela não edita — para avisar, em vez de apagar. */
export function outrasCondicoes(conditions: Condicoes | null | undefined): string[] {
  return Object.keys(conditions ?? {}).filter((chave) => chave !== CHAVE_VALOR);
}

/**
 * Grava o corte mantendo todo o resto.
 *
 * Sem valor, a chave sai fora em vez de ir a zero: `{}` quer dizer "sempre
 * envia", enquanto `{"valor_minimo": 0}` passaria por uma comparação à toa.
 */
export function comValorMinimo(
  conditions: Condicoes | null | undefined,
  valor: number | null
): Condicoes {
  const resto = { ...(conditions ?? {}) };
  delete resto[CHAVE_VALOR];
  return valor && valor > 0 ? { ...resto, [CHAVE_VALOR]: valor } : resto;
}
