import { normalizar } from "@/lib/agenda/ditado";
import { formatCurrency } from "@/lib/utils/format";

/**
 * Se a linha combina com o que foi digitado: sem ligar para acento nem
 * maiúscula, e com as palavras em qualquer ordem. "sportage tobias" acha o
 * Sportage do Tobias, que na linha aparece ao contrário.
 */
export function combinaComBusca(
  campos: (string | null | undefined)[],
  busca: string
) {
  const palavras = normalizar(busca).split(" ").filter(Boolean);
  if (palavras.length === 0) return true;
  const texto = normalizar(campos.filter(Boolean).join(" "));
  return palavras.every((palavra) => texto.includes(palavra));
}

/** O valor nas grafias em que se digita: 1140, 1140,00 e R$ 1.140,00. */
export function valorParaBusca(valor: number) {
  return `${valor.toFixed(2).replace(".", ",")} ${formatCurrency(valor)}`;
}

/** A data em número e com o mês por extenso: "16/12/2026 dezembro". */
export function dataParaBusca(data: string | null | undefined) {
  if (!data) return "";
  const [ano, mes, dia] = data.slice(0, 10).split("-");
  if (!ano || !mes || !dia) return "";
  const nome = new Date(Number(ano), Number(mes) - 1, 1).toLocaleDateString(
    "pt-BR",
    { month: "long" }
  );
  return `${dia}/${mes}/${ano} ${nome}`;
}
