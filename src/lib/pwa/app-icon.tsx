import { ImageResponse } from "next/og";

/**
 * O ícone do app no celular: o JG da marca, claro sobre azul-escuro.
 *
 * Os contornos foram redesenhados em cima de `public/favicon.png`, que é o
 * monograma original. Antes o ícone escrevia "JG" em letra comum, então o
 * atalho na tela inicial não era a marca da oficina.
 */
const J =
  "M487 189.500H560L610 191C571 195 545 214 533 252L424 660C407 722 377 751 316 751H116L155 609H254L248 640H275C300 640 315 626 322 602L419 234C427 206 451 189.500 487 189.500Z";
const G =
  "M614 408H908L878 505H650C633 505 621 515 614 536L565 703C559 723 567 736 586 736H696L719 651H641L662 584H855L798 782C789 809 761 834 730 834H488C445 834 421 799 432 752L508 482C521 438 562 408 614 408Z";

/** O azul do monograma original. */
const FUNDO = "#0d1c3c";

/** A caixa do desenho dentro da arte original de 1024. */
const CAIXA = { x: 116, y: 189, largura: 792, altura: 645 };

/**
 * `ocupacao` é quanto da largura o JG toma. O Android recorta o ícone
 * "maskable" em círculo, então ali ele precisa ser menor para não perder as
 * pontas.
 */
export function appIcon(size: number, ocupacao = 0.7) {
  const largura = size * ocupacao;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: FUNDO,
        }}
      >
        <svg
          width={largura}
          height={(largura * CAIXA.altura) / CAIXA.largura}
          viewBox={`${CAIXA.x} ${CAIXA.y} ${CAIXA.largura} ${CAIXA.altura}`}
        >
          <path d={J} fill="#ffffff" />
          <path d={G} fill="#c3c9d4" />
        </svg>
      </div>
    ),
    { width: size, height: size }
  );
}
