import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BOTAO,
  OPCAO,
  POSICAO_INICIAL,
  SOBRA_NA_BORDA,
  escreverPosicao,
  lerPosicao,
  lugarDasOpcoes,
  moverBotao,
} from "../src/lib/utils/botao-mais.ts";

// Área livre num iPhone de 375 px e num computador com o menu recolhido.
const CELULAR = { largura: 351, altura: 640 };
const COMPUTADOR = { largura: 1312, altura: 852 };

test("a posição guardada volta igual; o que não serve vira canto", () => {
  assert.deepEqual(lerPosicao(escreverPosicao({ x: 0.25, y: 0.8 })), {
    x: 0.25,
    y: 0.8,
  });
  assert.deepEqual(lerPosicao(escreverPosicao(POSICAO_INICIAL)), POSICAO_INICIAL);
  for (const ruim of [undefined, "", "abc", "500", "1001_0", "-1_5", "1_2_3"]) {
    assert.equal(lerPosicao(ruim), null, String(ruim));
  }
});

test("o botão acompanha o dedo pixel a pixel", () => {
  const curso = CELULAR.largura - BOTAO;
  const depois = moverBotao(POSICAO_INICIAL, -100, -200, CELULAR);
  assert.ok(Math.abs((1 - depois.x) * curso - 100) < 0.001);
  assert.ok(Math.abs((1 - depois.y) * (CELULAR.altura - BOTAO) - 200) < 0.001);
});

test("o botão não sai da tela, por mais longe que o dedo vá", () => {
  assert.deepEqual(moverBotao({ x: 0.5, y: 0.5 }, 9999, 9999, CELULAR), { x: 1, y: 1 });
  assert.deepEqual(moverBotao({ x: 0.5, y: 0.5 }, -9999, -9999, CELULAR), { x: 0, y: 0 });
  const semEspaco = moverBotao({ x: 0.5, y: 0.5 }, 10, 10, { largura: 0, altura: 0 });
  assert.ok(Number.isFinite(semEspaco.x) && Number.isFinite(semEspaco.y));
});

/** Centro do botão e de cada opção. */
function centros(posicao: { x: number; y: number }, area: typeof CELULAR) {
  return {
    botao: {
      x: posicao.x * (area.largura - BOTAO) + BOTAO / 2,
      y: posicao.y * (area.altura - BOTAO) + BOTAO / 2,
    },
    opcoes: lugarDasOpcoes(posicao, area, 4).map((opcao) => ({
      x: opcao.left + OPCAO / 2,
      y: opcao.top + OPCAO / 2,
    })),
  };
}

const distancia = (
  a: { x: number; y: number },
  b: { x: number; y: number }
) => Math.hypot(a.x - b.x, a.y - b.y);

test("em qualquer lugar da tela, as opções cabem e ficam em volta do botão, de um lado só", () => {
  // As duas últimas: um celular bem estreito e um deitado.
  const telas = [CELULAR, COMPUTADOR, { largura: 296, altura: 480 }, { largura: 640, altura: 254 }];
  for (const area of telas) {
    for (let x = 0; x <= 1; x += 0.05) {
      for (let y = 0; y <= 1; y += 0.05) {
        const onde = `${area.largura}x${area.altura} em ${x.toFixed(2)},${y.toFixed(2)}`;
        const { botao, opcoes } = centros({ x, y }, area);
        const raio = distancia(botao, opcoes[0]);
        assert.ok(raio >= (BOTAO + OPCAO) / 2 + 8, `encosta no botão: ${onde}`);

        opcoes.forEach((opcao, indice) => {
          assert.ok(
            Math.abs(distancia(botao, opcao) - raio) < 0.01,
            `distância diferente: ${onde}`
          );
          const folga = OPCAO / 2 - SOBRA_NA_BORDA - 0.1;
          assert.ok(
            opcao.x >= folga &&
              opcao.y >= folga &&
              opcao.x <= area.largura - folga &&
              opcao.y <= area.altura - folga,
            `fora da tela: ${onde}`
          );
          for (const outra of opcoes.slice(indice + 1)) {
            assert.ok(distancia(opcao, outra) >= OPCAO + 5, `encostadas: ${onde}`);
          }
        });

        // Um lado só: todas do mesmo lado de uma reta que passa pelo botão.
        const meio = {
          x: opcoes.reduce((soma, o) => soma + o.x - botao.x, 0),
          y: opcoes.reduce((soma, o) => soma + o.y - botao.y, 0),
        };
        for (const opcao of opcoes) {
          const lado =
            (opcao.x - botao.x) * meio.x + (opcao.y - botao.y) * meio.y;
          assert.ok(lado >= -0.01, `deu a volta inteira: ${onde}`);
        }
      }
    }
  }
});

test("no canto de sempre, vão de cima do botão até a esquerda dele", () => {
  const { botao, opcoes } = centros(POSICAO_INICIAL, CELULAR);
  const [esquerda, , , cima] = opcoes;
  assert.ok(Math.abs(esquerda.y - botao.y) < 0.01 && esquerda.x < botao.x);
  assert.ok(Math.abs(cima.x - botao.x) < 0.01 && cima.y < botao.y);
});

test("a ordem de leitura não vira de ponta-cabeça quando ele muda de lado", () => {
  const embaixo = centros({ x: 0.5, y: 1 }, CELULAR).opcoes;
  const emCima = centros({ x: 0.5, y: 0 }, CELULAR).opcoes;
  assert.ok(embaixo[0].x < embaixo[3].x);
  assert.ok(emCima[0].x < emCima[3].x);
  for (const x of [0, 1]) {
    const lateral = centros({ x, y: 0.5 }, CELULAR).opcoes;
    assert.ok(lateral[0].y < lateral[3].y);
  }
});

test("cada opção cresce de dentro do botão", () => {
  const posicao = { x: 0.3, y: 0.9 };
  const { botao } = centros(posicao, COMPUTADOR);
  for (const opcao of lugarDasOpcoes(posicao, COMPUTADOR, 4)) {
    assert.ok(Math.abs(opcao.left + opcao.origemX - botao.x) < 0.001);
    assert.ok(Math.abs(opcao.top + opcao.origemY - botao.y) < 0.001);
  }
});
