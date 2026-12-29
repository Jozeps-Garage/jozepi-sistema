/**
 * As contas do botão "+": onde ele fica e para onde vão as opções.
 *
 * Fica fora do componente porque o layout (server component) também lê daqui,
 * como em `sidebar-cookie.ts`.
 */

/** Lado do botão, em pixels. */
export const BOTAO = 56;
/** Diâmetro de cada opção que sai dele. */
export const OPCAO = 72;
const ENTRE_OPCOES = 6;

/** A área livre já tem margem até a borda da tela; as opções podem usar um
 *  pouco dela, para ficarem na mesma linha do botão quando ele está no canto. */
export const SOBRA_NA_BORDA = 10;

/** Quanto o dedo pode tremer sem que o toque vire arrasto. */
export const FOLGA_DO_TOQUE = 8;

/**
 * Lugar do botão dentro da área livre da tela, de 0 a 1 em cada direção.
 *
 * Fração, e não pixel: girar o celular, abrir o menu lateral ou diminuir a
 * janela muda o tamanho da área, e o botão continua dentro dela sem conta.
 */
export interface Posicao {
  x: number;
  y: number;
}

export interface Area {
  largura: number;
  altura: number;
}

/** Embaixo, à direita: onde ele sempre esteve. */
export const POSICAO_INICIAL: Posicao = { x: 1, y: 1 };

export const POSICAO_COOKIE = "botao-mais";
export const POSICAO_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function entre(minimo: number, valor: number, maximo: number) {
  return Math.min(Math.max(valor, minimo), Math.max(minimo, maximo));
}

export function escreverPosicao({ x, y }: Posicao) {
  return `${Math.round(x * 1000)}_${Math.round(y * 1000)}`;
}

/** `null` quando ele nunca foi movido, ou quando o que está guardado não serve. */
export function lerPosicao(guardado: string | undefined): Posicao | null {
  const partes = /^(\d{1,4})_(\d{1,4})$/.exec(guardado ?? "");
  if (!partes) return null;
  const x = Number(partes[1]) / 1000;
  const y = Number(partes[2]) / 1000;
  return x <= 1 && y <= 1 ? { x, y } : null;
}

/** Para onde vai o botão quando o dedo andou `dx`, `dy` pixels. */
export function moverBotao(
  inicio: Posicao,
  dx: number,
  dy: number,
  area: Area
): Posicao {
  const cursoX = Math.max(1, area.largura - BOTAO);
  const cursoY = Math.max(1, area.altura - BOTAO);
  return {
    x: entre(0, inicio.x + dx / cursoX, 1),
    y: entre(0, inicio.y + dy / cursoY, 1),
  };
}

export interface LugarDaOpcao {
  left: number;
  top: number;
  /** O centro do botão visto de dentro da opção: é daí que ela cresce. */
  origemX: number;
  origemY: number;
}

/** Quanto da volta as opções ocupam: meia volta é o mais junto do botão; um
 *  quarto é o que sobra quando ele está no canto da tela. */
const VOLTAS = [180, 165, 150, 135, 120, 105, 90];
const PASSO_DA_DIRECAO = 5;

const radianos = (graus: number) => (graus * Math.PI) / 180;

/**
 * As opções em volta do botão, todas à mesma distância dele, só de um lado: o
 * que tem mais tela livre. Quanto menos espaço, menor a volta e mais longe elas
 * ficam, porque precisam caber sem encostar uma na outra.
 */
export function lugarDasOpcoes(
  posicao: Posicao,
  area: Area,
  quantas: number
): LugarDaOpcao[] {
  const centroX = posicao.x * Math.max(0, area.largura - BOTAO) + BOTAO / 2;
  const centroY = posicao.y * Math.max(0, area.altura - BOTAO) + BOTAO / 2;

  // Para o meio da tela, que é onde sobra espaço. O pixel a mais para cima
  // decide quando ele já está bem no meio.
  const alvoX = area.largura / 2 - centroX;
  const alvoY = area.altura / 2 - centroY - 1;

  const minimo = OPCAO / 2 - SOBRA_NA_BORDA;
  const cabe = ({ x, y }: { x: number; y: number }) =>
    x >= minimo - 0.01 &&
    y >= minimo - 0.01 &&
    x <= area.largura - minimo + 0.01 &&
    y <= area.altura - minimo + 0.01;

  function emVolta(volta: number, direcao: number) {
    const passo = volta / (quantas - 1);
    const raio = (OPCAO + ENTRE_OPCOES) / (2 * Math.sin(radianos(passo / 2)));
    return Array.from({ length: quantas }, (_, indice) => {
      const angulo = radianos(direcao - volta / 2 + indice * passo);
      return {
        x: centroX + raio * Math.cos(angulo),
        y: centroY + raio * Math.sin(angulo),
      };
    });
  }

  let centros: { x: number; y: number }[] | null = null;
  for (const volta of VOLTAS) {
    let melhor = -Infinity;
    for (let direcao = 0; direcao < 360; direcao += PASSO_DA_DIRECAO) {
      const nota =
        alvoX * Math.cos(radianos(direcao)) + alvoY * Math.sin(radianos(direcao));
      if (nota <= melhor) continue;
      const tentativa = emVolta(volta, direcao);
      if (!tentativa.every(cabe)) continue;
      melhor = nota;
      centros = tentativa;
    }
    if (centros) break;
  }

  // Tela pequena demais para qualquer volta: aponta para o meio assim mesmo.
  centros ??= emVolta(90, (Math.atan2(alvoY, alvoX) * 180) / Math.PI);

  // Na ordem de leitura: da esquerda para a direita, ou de cima para baixo
  // quando elas se abrem para o lado.
  const primeira = centros[0];
  const ultima = centros[quantas - 1];
  const deLado =
    Math.abs(ultima.y - primeira.y) > Math.abs(ultima.x - primeira.x) + 1;
  if (deLado ? primeira.y > ultima.y : primeira.x > ultima.x) centros.reverse();

  return centros.map(({ x, y }) => ({
    left: x - OPCAO / 2,
    top: y - OPCAO / 2,
    origemX: centroX - x + OPCAO / 2,
    origemY: centroY - y + OPCAO / 2,
  }));
}
