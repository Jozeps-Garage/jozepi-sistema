"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Aviso, LINK_DE_TEXTO, Moldura } from "@/components/auth/moldura";
import { Button } from "@/components/ui/button";
import { CampoDeSenha } from "@/components/ui/campo-de-senha";
import { Input } from "@/components/ui/input";
import { avisoDoLogin, mensagemDeErro } from "@/lib/auth/mensagens";
import { createClient } from "@/lib/supabase/client";
import { forgetOwnWorkshop } from "@/lib/supabase/current-profile";

/** Só o Safari do iPhone e do iPad tem esta propriedade. */
function noAppDoIphone() {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function LoginForm({ motivo }: { motivo?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [recuperando, setRecuperando] = useState(false);
  const [noIphone, setNoIphone] = useState(false);
  const [enviadoPara, setEnviadoPara] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(() => avisoDoLogin(motivo));
  const [ocupado, setOcupado] = useState(false);

  async function entrar(endereco: string) {
    const { error } = await createClient().auth.signInWithPassword({
      email: endereco,
      password: senha,
    });
    if (error) throw error;
    // Entrou: o que a aba tiver guardado é de outra conta.
    forgetOwnWorkshop();
    router.push("/");
    router.refresh();
  }

  async function pedirLink(endereco: string) {
    const { error } = await createClient().auth.resetPasswordForEmail(endereco, {
      redirectTo: `${window.location.origin}/auth/callback?next=/redefinir-senha`,
    });
    if (error) throw error;
    setEnviadoPara(endereco);
  }

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    if (ocupado) return;
    const endereco = email.trim();
    setErro(null);
    setEnviadoPara(null);

    if (!/^\S+@\S+\.\S+$/.test(endereco)) {
      setErro("Confira o e-mail.");
      return;
    }
    if (!recuperando && !senha) {
      setErro("Informe a senha.");
      return;
    }

    setOcupado(true);
    try {
      if (recuperando) {
        await pedirLink(endereco);
        setOcupado(false);
      } else {
        // Dando certo, o botão continua ocupado até a tela trocar.
        await entrar(endereco);
      }
    } catch (falha) {
      setErro(
        mensagemDeErro(
          falha,
          recuperando
            ? "Não consegui enviar o link. Tente de novo."
            : "Não consegui entrar. Tente de novo."
        )
      );
      setOcupado(false);
    }
  }

  function trocarModo() {
    setRecuperando((atual) => !atual);
    setNoIphone(noAppDoIphone());
    setErro(null);
    setEnviadoPara(null);
    setSenha("");
  }

  return (
    <Moldura
      titulo={recuperando ? "Recuperar senha" : "Entrar"}
      descricao={
        recuperando
          ? "Enviamos um link para você criar uma senha nova."
          : undefined
      }
    >
      <form onSubmit={enviar} noValidate className="space-y-5">
        {erro && <Aviso tom="erro">{erro}</Aviso>}
        {enviadoPara && (
          <Aviso tom="certo">
            Se {enviadoPara} tiver conta, o link chega em alguns minutos. Abra
            neste mesmo aparelho e navegador. Se não chegar, olhe o spam.
          </Aviso>
        )}
        {/* O app da tela de início guarda tudo separado do Safari: o link do
            e-mail abre lá, e lá ninguém pediu link nenhum. */}
        {recuperando && noIphone && !enviadoPara && (
          <Aviso tom="certo">
            Peça o link pelo Safari, e não por aqui: o e-mail abre no Safari, e o
            link só funciona onde foi pedido.
          </Aviso>
        )}

        {/* Os campos ficam sem `name` de propósito: apertar o botão antes de a
            página terminar de carregar faz o navegador enviar sozinho, e com
            nome a senha iria parar no endereço da página. */}
        <Input
          id="email"
          label="E-mail"
          type="email"
          value={email}
          onChange={(evento) => setEmail(evento.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
        />

        {!recuperando && (
          <CampoDeSenha
            id="senha"
            label="Senha"
            value={senha}
            onChange={(evento) => setSenha(evento.target.value)}
            autoComplete="current-password"
          />
        )}

        <div>
          <Button type="submit" className="w-full" loading={ocupado}>
            {!recuperando ? "Entrar" : enviadoPara ? "Enviar outro" : "Enviar link"}
          </Button>
          <button type="button" onClick={trocarModo} className={`mt-2 ${LINK_DE_TEXTO}`}>
            {recuperando ? "Voltar para entrar" : "Esqueci minha senha"}
          </button>
        </div>
      </form>
    </Moldura>
  );
}
