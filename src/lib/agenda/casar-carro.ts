import { VEHICLE_BRANDS } from "@/lib/vehicles/vehicle-brands";

/**
 * Reconhecer o carro que foi falado entre os carros **daquele cliente**.
 *
 * O ditado escreve como ouviu ("Honix", "T cross", "HB 20"), e o cadastro
 * mistura marca, modelo e cor no mesmo campo ("Saveiro vermelha", "VW Tera").
 * Por isso a comparação é por palavra e por som, e a marca sozinha não basta:
 * "Nissan Kicks" não é o "Nissan Kait" só porque os dois são Nissan.
 */

export interface CarroDoCadastro {
  id: string;
  nome: string;
  placa?: string | null;
}

export interface CarroAchado<T> {
  achado: T | null;
  /** Igual ao que foi dito, ou só parecido — o parecido pede conferência. */
  certeza: "certo" | "parecido" | "nenhum";
  /** Mais de um carro serve do mesmo jeito: quem escolhe é ele. */
  empate: boolean;
}

/** Minúsculas, sem acento, só letras e números. */
function palavras(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** O que soa igual fica igual: "Honix" e "Onix", "Cruse" e "Cruze". */
export function som(palavra: string) {
  return palavra
    .replace(/ph/g, "f")
    .replace(/([^cln]|^)h/g, "$1")
    .replace(/qu(?=[ei])|ck|k|q/g, "c")
    .replace(/w/g, "v")
    .replace(/y/g, "i")
    .replace(/z/g, "s")
    .replace(/([a-z])\1+/g, "$1");
}

const CORES = new Set(
  "branco branca preto preta prata cinza vermelho vermelha azul verde amarelo amarela bege marrom dourado dourada laranja grafite chumbo vinho roxo roxa"
    .split(" ")
    .map(som)
);

const MARCAS = new Set(
  [...VEHICLE_BRANDS, "VW", "Volks", "Mercedes", "Citroen", "KTM", "Yamaha"]
    .flatMap(palavras)
    .map(som)
);

function separar(texto: string) {
  const todas = palavras(texto).map(som);
  return {
    inteiro: palavras(texto).join(" "),
    modelo: todas.filter((p) => !MARCAS.has(p) && !CORES.has(p)),
    marca: todas.filter((p) => MARCAS.has(p)),
    cor: todas.filter((p) => CORES.has(p)),
  };
}

const temNumero = (palavra: string) => /\d/.test(palavra);

/** Quantas letras é preciso trocar para uma palavra virar a outra. */
function distancia(a: string, b: string) {
  let linha = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const nova = [i];
    for (let j = 1; j <= b.length; j += 1) {
      nova[j] = Math.min(
        linha[j] + 1,
        nova[j - 1] + 1,
        linha[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    linha = nova;
  }
  return linha[b.length];
}

/** Uma letra de diferença, e só em palavra comprida e sem número. */
function parecidas(a: string, b: string) {
  return (
    a.length >= 5 &&
    b.length >= 5 &&
    !temNumero(a) &&
    !temNumero(b) &&
    distancia(a, b) <= 1
  );
}

const emComum = (a: readonly string[], b: readonly string[]) =>
  a.filter((palavra) => b.includes(palavra)).length;

function pontuar(dito: ReturnType<typeof separar>, nome: string) {
  if (palavras(nome).join(" ") === dito.inteiro) {
    return { pontos: 200, certeza: "certo" as const };
  }
  const carro = separar(nome);
  // Marca e cor só desempatam ("o Volvo azul" contra o "Volvo S60").
  const desempate = emComum(dito.marca, carro.marca) * 3 + emComum(dito.cor, carro.cor) * 2;
  if (dito.modelo.length === 0) {
    return { pontos: desempate, certeza: "parecido" as const };
  }

  // Junto, porque o ditado separa: "t cross", "hb 20", "s 10".
  const ditoJunto = dito.modelo.join("");
  const carroJunto = carro.modelo.join("");
  if (ditoJunto === carroJunto) {
    return { pontos: 100 + desempate, certeza: "certo" as const };
  }

  // T1 e T2 têm o resto igual e são carros diferentes. Já "320" é o "320i".
  const numerosDitos = dito.modelo.filter(temNumero);
  const numerosDoCarro = carro.modelo.filter(temNumero);
  const mesmoNumero =
    numerosDoCarro.some((numero) => ditoJunto.includes(numero)) ||
    numerosDitos.some((numero) => numero.length >= 3 && carroJunto.includes(numero));
  if (numerosDitos.length > 0 && numerosDoCarro.length > 0 && !mesmoNumero) {
    return { pontos: 0, certeza: "nenhum" as const };
  }

  const iguais = dito.modelo.filter(
    (palavra) => palavra.length > 1 && carro.modelo.includes(palavra)
  ).length;
  if (iguais > 0) {
    return { pontos: 40 * iguais + desempate, certeza: "certo" as const };
  }

  const quase =
    mesmoNumero ||
    dito.modelo.some((a) => carro.modelo.some((b) => parecidas(a, b)));
  return quase
    ? { pontos: 20 + desempate, certeza: "parecido" as const }
    : { pontos: 0, certeza: "nenhum" as const };
}

/** A placa é a identificação mais segura; o nome só vale sem ela. */
export function casarCarro<T extends CarroDoCadastro>(
  dito: { veiculo: string | null; placa: string | null },
  carros: readonly T[]
): CarroAchado<T> {
  const nada = { achado: null, certeza: "nenhum" as const, empate: false };

  if (dito.placa) {
    const limpa = (placa: string) => placa.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const porPlaca = carros.find(
      (carro) => carro.placa && limpa(carro.placa) === limpa(dito.placa!)
    );
    if (porPlaca) return { achado: porPlaca, certeza: "certo", empate: false };
  }
  if (!dito.veiculo) return nada;

  const alvo = separar(dito.veiculo);
  const notas = carros
    .map((carro) => ({ carro, ...pontuar(alvo, carro.nome) }))
    .filter((nota) => nota.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos);

  if (notas.length === 0) return nada;
  if (notas.length > 1 && notas[0].pontos === notas[1].pontos) {
    return { ...nada, empate: true };
  }
  return { achado: notas[0].carro, certeza: notas[0].certeza as "certo" | "parecido", empate: false };
}
