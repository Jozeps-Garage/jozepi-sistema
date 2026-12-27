import Anthropic from "@anthropic-ai/sdk";

/**
 * O que sobrou da Central de Gestores: a leitura de nota do fornecedor é o
 * único lugar do sistema que fala com a Anthropic.
 *
 * Os nomes com "agent" e a variável AGENT_MODEL ficaram como estavam de
 * propósito — AGENT_MODEL pode estar configurada na Vercel, e renomear aqui
 * derrubaria a leitura de nota em produção sem aviso.
 */
export const DEFAULT_AGENT_MODEL = "claude-opus-5-5";

/**
 * Teto de resposta por volta. Baixo de propósito: a leitura devolve os campos
 * de uma despesa, não um texto, e cada token é dinheiro. Se um dia uma nota
 * grande sair cortada, é esse número que sobe.
 */
export const MAX_TOKENS_POR_VOLTA = 8_000;

export function agentModel() {
  return process.env.AGENT_MODEL?.trim() || DEFAULT_AGENT_MODEL;
}

export function hasAnthropicKey() {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

/**
 * Só o servidor chama isso. A chave fala com a Anthropic em nome da oficina,
 * então nunca vai para o navegador — é o mesmo cuidado da chave da Notaas.
 */
export function createAnthropicClient() {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "ANTHROPIC_API_KEY não está configurada no servidor. Sem ela a leitura de nota não funciona."
    );
  }
  return new Anthropic({ apiKey });
}

export type { Anthropic };
