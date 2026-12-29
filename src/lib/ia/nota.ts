import {
  MAX_TOKENS_POR_VOLTA,
  agentModel,
  createAnthropicClient,
  type Anthropic,
} from "@/lib/ia/anthropic";
import type { DiscountType } from "@/lib/finance/discount";
import { formatMoneyInput } from "@/lib/utils/money";

/** O que dá para tirar de uma nota de fornecedor. */
export interface NotaLida {
  fornecedor: string | null;
  documento: string | null;
  numero_nota: string | null;
  data_emissao: string | null;
  vencimento: string | null;
  valor_total: number | null;
  desconto: number | null;
  acrescimo: number | null;
  itens: { descricao: string; quantidade: number; valor_unitario: number }[];
  categoria_sugerida: string | null;
  em_duvida: string[];
}

export interface Fornecedor {
  id: string;
  name: string;
  trade_name?: string | null;
}

export interface Categoria {
  id: string;
  name: string;
}

/**
 * A ferramenta existe só para a resposta vir em campo, não em prosa.
 *
 * `strict: true` faz a API garantir que o que chega bate com este formato —
 * é o que permite confiar no JSON sem validar campo a campo depois. Não dá
 * para obrigar o modelo a chamar a ferramenta (o modelo recusa `tool_choice`
 * forçado), então a instrução pede pelo nome e o código trata o caso de ele
 * responder em texto.
 */
export const FERRAMENTA_NOTA: Anthropic.Beta.BetaTool = {
  name: "registrar_nota",
  description: "Devolve os campos lidos da nota para preencher a despesa.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      fornecedor: { type: ["string", "null"], description: "Razão social ou nome fantasia de quem emitiu." },
      documento: { type: ["string", "null"], description: "CNPJ ou CPF do emitente, só dígitos." },
      numero_nota: { type: ["string", "null"], description: "Número da nota." },
      data_emissao: { type: ["string", "null"], description: "AAAA-MM-DD." },
      vencimento: { type: ["string", "null"], description: "AAAA-MM-DD. Nulo se a nota não disser." },
      valor_total: { type: ["number", "null"], description: "Valor total a pagar, em reais." },
      desconto: { type: ["number", "null"], description: "Desconto em reais, se houver." },
      acrescimo: { type: ["number", "null"], description: "Frete, juros ou outro acréscimo em reais." },
      itens: {
        type: "array",
        description: "As linhas da nota. Vazio se não der para ler.",
        items: {
          type: "object",
          properties: {
            descricao: { type: "string" },
            quantidade: { type: "number" },
            valor_unitario: { type: "number" },
          },
          required: ["descricao", "quantidade", "valor_unitario"],
          additionalProperties: false,
        },
      },
      categoria_sugerida: { type: ["string", "null"], description: "Uma das categorias oferecidas, pelo nome exato." },
      em_duvida: {
        type: "array",
        description: "O que você não conseguiu ler com certeza. Uma frase curta por item.",
        items: { type: "string" },
      },
    },
    required: [
      "fornecedor",
      "documento",
      "numero_nota",
      "data_emissao",
      "vencimento",
      "valor_total",
      "desconto",
      "acrescimo",
      "itens",
      "categoria_sugerida",
      "em_duvida",
    ],
    additionalProperties: false,
  } as Anthropic.Beta.BetaTool["input_schema"],
};

export function buildNotaPrompt(input: {
  fornecedores: Fornecedor[];
  categorias: Categoria[];
  hoje: string;
}) {
  const fornecedores = input.fornecedores.length
    ? input.fornecedores.map((f) => `- ${f.name}${f.trade_name ? ` (${f.trade_name})` : ""}`).join("\n")
    : "- (nenhum cadastrado ainda)";
  const categorias = input.categorias.length
    ? input.categorias.map((c) => `- ${c.name}`).join("\n")
    : "- (nenhuma cadastrada ainda)";

  return `Você lê notas de fornecedor da Jozep's Garage, uma estética automotiva, e devolve os campos para lançar a despesa. Hoje é ${input.hoje}.

Chame a ferramenta \`registrar_nota\` com o que conseguir ler. Regras:
- **Não invente.** Campo que a nota não traz vai nulo, e você diz em \`em_duvida\` o que ficou faltando. É melhor o Jozemar preencher um campo do que corrigir um valor errado que ele nem notou.
- Valor em número puro, com ponto decimal: 1234.56, nunca "R$ 1.234,56".
- Data sempre AAAA-MM-DD. A nota costuma vir em DD/MM/AAAA — converta. Ano com dois dígitos vira 20AA.
- \`valor_total\` é o que ele vai pagar. Se a nota mostrar bruto, desconto e líquido, ponha o **bruto** em valor_total e o abatimento em \`desconto\`, porque é assim que a tela calcula.
- Se o texto estiver cortado, ilegível ou não for uma nota, devolva tudo nulo e explique em \`em_duvida\`.

Fornecedores já cadastrados — se o emitente for um destes, use o nome **exatamente** como está aqui:
${fornecedores}

Categorias de despesa disponíveis — escolha uma pelo nome exato, ou deixe nulo se nenhuma servir:
${categorias}`;
}

/** Acha o cadastro que corresponde ao que a nota diz, sem exigir igualdade. */
export function acharFornecedor(nome: string | null, fornecedores: Fornecedor[]) {
  if (!nome) return null;
  const alvo = normalizar(nome);
  const exato = fornecedores.find(
    (f) => normalizar(f.name) === alvo || normalizar(f.trade_name ?? "") === alvo
  );
  if (exato) return exato;
  return (
    fornecedores.find((f) => {
      const candidato = normalizar(f.name);
      return candidato.length > 3 && (candidato.includes(alvo) || alvo.includes(candidato));
    }) ?? null
  );
}

export function acharCategoria(nome: string | null, categorias: Categoria[]) {
  if (!nome) return null;
  const alvo = normalizar(nome);
  return categorias.find((c) => normalizar(c.name) === alvo) ?? null;
}

function normalizar(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export interface SugestaoDespesa {
  description: string;
  amount: string;
  invoiceNumber: string;
  date: string;
  dueDate: string;
  paymentStatus: "pago" | "pendente";
  supplierId: string;
  supplierName: string | null;
  fornecedorNovo: string | null;
  categoryId: string;
  categoryName: string | null;
  /**
   * Nota dá desconto em reais, nunca em porcentagem. O formulário guarda a
   * escolha entre os dois, e ela precisa vir junto: se ficasse a do usuário,
   * um "fixed" trocado por "percent" leria R$ 62,52 como 62,52%.
   */
  discountType: DiscountType;
  discountValue: string;
  surchargeValue: string;
  itens: { description: string; quantity: string; unitAmount: string }[];
  emDuvida: string[];
}

/**
 * Traduz o que foi lido para os campos do formulário.
 *
 * Fica separada da chamada à API de propósito: é aqui que mora a decisão de
 * como preencher, e assim dá para testar sem gastar token nenhum.
 *
 * O vencimento vira o critério de "pago ou pendente": nota com vencimento à
 * frente nasce pendente, que é o que o Jozemar faz à mão hoje.
 */
export function mapearParaFormulario(input: {
  nota: NotaLida;
  fornecedores: Fornecedor[];
  categorias: Categoria[];
  hoje: string;
}): SugestaoDespesa {
  const { nota, hoje } = input;
  const fornecedor = acharFornecedor(nota.fornecedor, input.fornecedores);
  const categoria = acharCategoria(nota.categoria_sugerida, input.categorias);

  const emissao = nota.data_emissao || hoje;
  const vencimento = nota.vencimento || "";
  const pendente = Boolean(vencimento) && vencimento > hoje;

  const descricao = [nota.fornecedor?.trim(), nota.numero_nota ? `NF ${nota.numero_nota}` : null]
    .filter(Boolean)
    .join(" · ");

  return {
    description: descricao || "Compra",
    amount: nota.valor_total && nota.valor_total > 0 ? formatMoneyInput(nota.valor_total) : "",
    invoiceNumber: nota.numero_nota ?? "",
    date: emissao,
    dueDate: vencimento,
    paymentStatus: pendente ? "pendente" : "pago",
    supplierId: fornecedor?.id ?? "",
    supplierName: fornecedor?.name ?? null,
    fornecedorNovo: !fornecedor && nota.fornecedor ? nota.fornecedor.trim() : null,
    categoryId: categoria?.id ?? "",
    categoryName: categoria?.name ?? null,
    discountType: "fixed",
    discountValue: nota.desconto && nota.desconto > 0 ? formatMoneyInput(nota.desconto) : "",
    surchargeValue: nota.acrescimo && nota.acrescimo > 0 ? formatMoneyInput(nota.acrescimo) : "",
    itens: nota.itens
      .filter((item) => item.descricao?.trim())
      .map((item) => ({
        description: item.descricao.trim(),
        // Vírgula: o formulário lê ponto como milhar, e 1.5 viraria 15.
        quantity: String(item.quantidade || 1).replace(".", ","),
        unitAmount: formatMoneyInput(item.valor_unitario || 0),
      })),
    emDuvida: nota.em_duvida ?? [],
  };
}

export interface EntradaDaNota {
  texto?: string;
  /** Foto ou PDF. O `mediaType` decide qual bloco a API recebe. */
  arquivo?: { base64: string; mediaType: string };
}

/**
 * Escolhe o bloco pelo tipo do arquivo.
 *
 * PDF vai como `document`, e não como `image`: a API extrai o texto e as
 * páginas por conta própria, o que lê melhor do que uma imagem da página.
 */
export function blocoDoArquivo(arquivo: {
  base64: string;
  mediaType: string;
}): Anthropic.Beta.BetaContentBlockParam {
  if (arquivo.mediaType === "application/pdf") {
    return {
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: arquivo.base64 },
    };
  }
  return {
    type: "image",
    source: {
      type: "base64",
      media_type: arquivo.mediaType as "image/jpeg",
      data: arquivo.base64,
    },
  };
}

/** Manda a nota para o modelo e devolve os campos. */
export async function lerNota(input: {
  entrada: EntradaDaNota;
  fornecedores: Fornecedor[];
  categorias: Categoria[];
  hoje: string;
}): Promise<{ nota: NotaLida } | { erro: string }> {
  const client = createAnthropicClient();

  const conteudo: Anthropic.Beta.BetaContentBlockParam[] = [];
  // O arquivo vem antes do texto: é a ordem que a API pede para documento.
  if (input.entrada.arquivo) {
    conteudo.push(blocoDoArquivo(input.entrada.arquivo));
  }
  conteudo.push({
    type: "text",
    text: input.entrada.texto?.trim()
      ? `Leia esta nota e chame registrar_nota:\n\n${input.entrada.texto.trim()}`
      : "Leia a nota do arquivo anexado e chame registrar_nota.",
  });

  const resposta = await client.beta.messages.create({
    model: agentModel(),
    max_tokens: MAX_TOKENS_POR_VOLTA,
    system: buildNotaPrompt(input),
    tools: [FERRAMENTA_NOTA],
    messages: [{ role: "user", content: conteudo }],
    output_config: { effort: "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });

  if (resposta.stop_reason === "refusal") {
    return { erro: "A leitura foi recusada por segurança. Lance a despesa à mão." };
  }

  const chamada = resposta.content.find(
    (bloco): bloco is Anthropic.Beta.BetaToolUseBlock =>
      bloco.type === "tool_use" && bloco.name === "registrar_nota"
  );

  if (!chamada) {
    const texto = resposta.content
      .filter((bloco): bloco is Anthropic.Beta.BetaTextBlock => bloco.type === "text")
      .map((bloco) => bloco.text)
      .join(" ")
      .trim();
    return {
      erro: texto
        ? `Não consegui ler como nota: ${texto.slice(0, 200)}`
        : "Não consegui ler essa nota.",
    };
  }

  return { nota: chamada.input as unknown as NotaLida };
}
