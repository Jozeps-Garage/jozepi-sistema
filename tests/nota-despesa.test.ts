import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  acharCategoria,
  acharFornecedor,
  blocoDoArquivo,
  buildNotaPrompt,
  mapearParaFormulario,
  type NotaLida,
} from "../src/lib/ia/nota.ts";

const HOJE = "2026-12-07";

const FORNECEDORES = [
  { id: "f1", name: "Distribuidora Auto Shine LTDA", trade_name: "Auto Shine" },
  { id: "f2", name: "Casa das Ceras", trade_name: null },
];

const CATEGORIAS = [
  { id: "c1", name: "Insumos" },
  { id: "c2", name: "Manutenção" },
];

function nota(over: Partial<NotaLida> = {}): NotaLida {
  return {
    fornecedor: null,
    documento: null,
    numero_nota: null,
    data_emissao: null,
    vencimento: null,
    valor_total: null,
    desconto: null,
    acrescimo: null,
    itens: [],
    categoria_sugerida: null,
    em_duvida: [],
    ...over,
  };
}

describe("achar o cadastro que a nota cita", () => {
  it("casa pelo nome exato, ignorando acento e caixa", () => {
    assert.equal(acharFornecedor("casa das ceras", FORNECEDORES)?.id, "f2");
    assert.equal(acharFornecedor("CASA DAS CERAS", FORNECEDORES)?.id, "f2");
  });

  it("casa pelo nome fantasia", () => {
    assert.equal(acharFornecedor("Auto Shine", FORNECEDORES)?.id, "f1");
  });

  it("casa quando a nota traz a razão social completa", () => {
    assert.equal(
      acharFornecedor("DISTRIBUIDORA AUTO SHINE LTDA - ME", FORNECEDORES)?.id,
      "f1"
    );
  });

  it("devolve nulo para fornecedor que não existe, em vez de chutar o parecido", () => {
    assert.equal(acharFornecedor("Posto Ipiranga", FORNECEDORES), null);
    assert.equal(acharFornecedor(null, FORNECEDORES), null);
  });

  it("categoria só casa exata: errar a categoria bagunça o relatório", () => {
    assert.equal(acharCategoria("insumos", CATEGORIAS)?.id, "c1");
    assert.equal(acharCategoria("Insumo", CATEGORIAS), null);
  });
});

describe("mapear a nota para o formulário", () => {
  it("monta descrição, valor e número a partir do que leu", () => {
    const s = mapearParaFormulario({
      nota: nota({
        fornecedor: "Casa das Ceras",
        numero_nota: "12345",
        valor_total: 1234.5,
        data_emissao: "2026-12-01",
      }),
      fornecedores: FORNECEDORES,
      categorias: CATEGORIAS,
      hoje: HOJE,
    });

    assert.equal(s.description, "Casa das Ceras · NF 12345");
    assert.equal(s.amount, "1.234,50");
    assert.equal(s.invoiceNumber, "12345");
    assert.equal(s.date, "2026-12-01");
    assert.equal(s.supplierId, "f2");
  });

  it("nasce pendente quando o vencimento é futuro, e pago quando não há", () => {
    const comVencimento = mapearParaFormulario({
      nota: nota({ valor_total: 100, vencimento: "2026-12-20" }),
      fornecedores: FORNECEDORES, categorias: CATEGORIAS, hoje: HOJE,
    });
    assert.equal(comVencimento.paymentStatus, "pendente");
    assert.equal(comVencimento.dueDate, "2026-12-20");

    const semVencimento = mapearParaFormulario({
      nota: nota({ valor_total: 100 }),
      fornecedores: FORNECEDORES, categorias: CATEGORIAS, hoje: HOJE,
    });
    assert.equal(semVencimento.paymentStatus, "pago");
    assert.equal(semVencimento.dueDate, "");
  });

  it("avisa que o fornecedor é novo em vez de deixar o campo em branco calado", () => {
    const s = mapearParaFormulario({
      nota: nota({ fornecedor: "Posto Ipiranga", valor_total: 300 }),
      fornecedores: FORNECEDORES, categorias: CATEGORIAS, hoje: HOJE,
    });
    assert.equal(s.supplierId, "");
    assert.equal(s.fornecedorNovo, "Posto Ipiranga");
  });

  it("passa desconto e acréscimo só quando existem", () => {
    const s = mapearParaFormulario({
      nota: nota({ valor_total: 500, desconto: 50, acrescimo: 0 }),
      fornecedores: FORNECEDORES, categorias: CATEGORIAS, hoje: HOJE,
    });
    assert.equal(s.discountValue, "50,00");
    assert.equal(s.surchargeValue, "");
  });

  it("diz que o desconto é em reais, não em porcentagem", () => {
    const s = mapearParaFormulario({
      nota: nota({ valor_total: 1250.4, desconto: 62.52, acrescimo: 48 }),
      fornecedores: FORNECEDORES, categorias: CATEGORIAS, hoje: HOJE,
    });
    // Sem isso, um formulário deixado em "percent" leria 62,52 como 62,52%.
    assert.equal(s.discountType, "fixed");
    assert.equal(s.discountValue, "62,52");
    assert.equal(s.surchargeValue, "48,00");
  });

  it("não inventa valor quando a nota não trouxe", () => {
    const s = mapearParaFormulario({
      nota: nota({ fornecedor: "Casa das Ceras", em_duvida: ["O valor total está borrado."] }),
      fornecedores: FORNECEDORES, categorias: CATEGORIAS, hoje: HOJE,
    });
    assert.equal(s.amount, "");
    assert.deepEqual(s.emDuvida, ["O valor total está borrado."]);
  });

  it("usa hoje como data quando a nota não tem emissão", () => {
    const s = mapearParaFormulario({
      nota: nota({ valor_total: 10 }),
      fornecedores: FORNECEDORES, categorias: CATEGORIAS, hoje: HOJE,
    });
    assert.equal(s.date, HOJE);
  });

  it("traz os itens já no formato da tela e descarta linha sem descrição", () => {
    const s = mapearParaFormulario({
      nota: nota({
        valor_total: 180,
        itens: [
          { descricao: "Cera líquida 500ml", quantidade: 2, valor_unitario: 65 },
          { descricao: "  ", quantidade: 1, valor_unitario: 50 },
        ],
      }),
      fornecedores: FORNECEDORES, categorias: CATEGORIAS, hoje: HOJE,
    });
    assert.equal(s.itens.length, 1);
    assert.deepEqual(s.itens[0], {
      description: "Cera líquida 500ml",
      quantity: "2",
      unitAmount: "65,00",
    });
  });
});

describe("prompt da leitura", () => {
  const prompt = buildNotaPrompt({ fornecedores: FORNECEDORES, categorias: CATEGORIAS, hoje: HOJE });

  it("oferece os cadastros que existem, para o modelo casar em vez de criar", () => {
    assert.ok(prompt.includes("Distribuidora Auto Shine LTDA"));
    assert.ok(prompt.includes("Insumos"));
  });

  it("manda não inventar e diz a data de hoje", () => {
    assert.ok(prompt.includes("Não invente"));
    assert.ok(prompt.includes(HOJE));
  });

  it("aguenta oficina sem nenhum cadastro", () => {
    const vazio = buildNotaPrompt({ fornecedores: [], categorias: [], hoje: HOJE });
    assert.ok(vazio.includes("nenhum cadastrado ainda"));
  });
});

describe("bloco do arquivo", () => {
  it("manda PDF como documento, não como imagem", () => {
    const bloco = blocoDoArquivo({ base64: "JVBERi0x", mediaType: "application/pdf" });
    assert.equal(bloco.type, "document");
    assert.deepEqual(bloco.type === "document" ? bloco.source : null, {
      type: "base64",
      media_type: "application/pdf",
      data: "JVBERi0x",
    });
  });

  it("manda foto como imagem, com o tipo que veio", () => {
    const bloco = blocoDoArquivo({ base64: "/9j/4AAQ", mediaType: "image/png" });
    assert.equal(bloco.type, "image");
    assert.equal(
      bloco.type === "image" && bloco.source.type === "base64"
        ? bloco.source.media_type
        : null,
      "image/png"
    );
  });
});

describe("itens da nota", () => {
  it("quantidade quebrada vai com vírgula, que é como o formulário lê", () => {
    const sugestao = mapearParaFormulario({
      nota: nota({
        itens: [{ descricao: "Pano por quilo", quantidade: 1.5, valor_unitario: 40 }],
      }),
      fornecedores: FORNECEDORES,
      categorias: CATEGORIAS,
      hoje: HOJE,
    });
    assert.equal(sugestao.itens[0].quantity, "1,5");
  });
});
