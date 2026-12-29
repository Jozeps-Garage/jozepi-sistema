import { getInviteLoginError } from "@/lib/invites";

/** O Supabase responde em inglês. Aqui fica o que dá para dizer melhor. */
const POR_CODIGO: Record<string, string> = {
  invalid_credentials: "E-mail ou senha incorretos.",
  email_not_confirmed:
    "Falta confirmar o e-mail. Abra o link que enviamos quando a conta foi criada.",
  email_address_invalid: "Confira o e-mail.",
  email_exists: "Este e-mail já tem conta. É só entrar com ele.",
  user_already_exists: "Este e-mail já tem conta. É só entrar com ele.",
  user_banned: "Esta conta está bloqueada.",
  weak_password: "Escolha uma senha mais forte.",
  same_password: "A senha nova precisa ser diferente da atual.",
  session_not_found: "O link venceu. Peça outro em “Esqueci minha senha”.",
};

export function mensagemDeErro(erro: unknown, padrao: string) {
  const { code, status, name } = (erro ?? {}) as {
    code?: string;
    status?: number;
    name?: string;
  };
  if (code && POR_CODIGO[code]) return POR_CODIGO[code];
  if (name === "AuthSessionMissingError") return POR_CODIGO.session_not_found;
  if (status === 429) return "Muitas tentativas. Espere um pouco e tente de novo.";
  if (name === "AuthRetryableFetchError" || erro instanceof TypeError) {
    return "Não consegui conectar. Confira a internet e tente de novo.";
  }
  console.error("entrada:", erro);
  return padrao;
}

/** O motivo que vem no endereço quando outra tela manda para o login. */
export function avisoDoLogin(codigo: string | null | undefined) {
  if (codigo === "link") {
    return "Este link não funcionou aqui. Se era para confirmar a conta, é só entrar. Se era para trocar a senha, peça outro em “Esqueci minha senha” e abra neste mesmo navegador.";
  }
  return getInviteLoginError(codigo);
}

/**
 * Para onde ir depois do link do e-mail. Só caminho daqui de dentro: colado ao
 * endereço do site, "@outro.com" ou "//outro.com" levavam para fora.
 */
export function destinoInterno(pedido: string | null | undefined) {
  return pedido && /^\/(?![/\\])/.test(pedido) ? pedido : "/";
}
