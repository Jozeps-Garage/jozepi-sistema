/**
 * O que as telas de Configurações leem do que foi digitado. Em dúvida, devolve
 * null e a tela avisa: um campo apagado não pode virar 1 sem ninguém ver.
 */

/** Quantos carros cabem no mesmo horário: inteiro, de 1 em diante. */
export function lerCapacidade(texto: string): number | null {
  const limpo = texto.trim();
  if (!/^\d{1,3}$/.test(limpo)) return null;
  const numero = Number(limpo);
  return numero >= 1 ? numero : null;
}

/** A alíquota de 0 a 100, com vírgula ou ponto. Vazio é "não informada". */
export function lerAliquota(texto: string): { valor: number | null } | { erro: string } {
  const limpo = texto.replace("%", "").trim().replace(",", ".");
  if (limpo === "") return { valor: null };
  const numero = /^\d+(\.\d+)?$/.test(limpo) ? Number(limpo) : NaN;
  if (!(numero >= 0 && numero <= 100)) return { erro: "A alíquota do ISS vai de 0 a 100." };
  return { valor: numero };
}

/**
 * O código de tributação nacional (cTribNac), com ou sem pontos: 6 números.
 *
 * Com 5, não completamos com zero. Pode ser o nacional sem o zero da frente,
 * mas também o código da prefeitura, que é outro, e isso sai em nota fiscal.
 */
export function lerCodigoNacional(
  texto: string
): { valor: string | null } | { erro: string } {
  const limpo = texto.replace(/[\s.\-/]/g, "");
  if (limpo === "") return { valor: null };
  if (/^\d{6}$/.test(limpo)) return { valor: limpo };
  return {
    erro: "Aqui vai o código nacional, de 6 números. Se o seu tem outro tamanho, deixe em branco e confirme com o contador.",
  };
}
