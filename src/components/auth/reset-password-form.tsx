"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Aviso, LINK_DE_TEXTO } from "@/components/auth/moldura";
import { Button } from "@/components/ui/button";
import { CampoDeSenha } from "@/components/ui/campo-de-senha";
import { mensagemDeErro } from "@/lib/auth/mensagens";
import { createClient } from "@/lib/supabase/client";

export function ResetPasswordForm() {
  const router = useRouter();
  const [senha, setSenha] = useState("");
  const [repetida, setRepetida] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [trocada, setTrocada] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    if (ocupado) return;
    setErro(null);
    if (senha.length < 6) {
      setErro("A senha precisa ter pelo menos 6 caracteres.");
      return;
    }
    if (senha !== repetida) {
      setErro("As senhas não são iguais.");
      return;
    }

    setOcupado(true);
    try {
      const { error } = await createClient().auth.updateUser({ password: senha });
      if (error) throw error;
      // O link do e-mail já deixou a pessoa dentro: não há login para fazer.
      setTrocada(true);
      window.setTimeout(() => {
        router.push("/");
        router.refresh();
      }, 1200);
    } catch (falha) {
      setErro(mensagemDeErro(falha, "Não consegui trocar a senha. Tente de novo."));
      setOcupado(false);
    }
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-5">
      {erro && <Aviso tom="erro">{erro}</Aviso>}
      {trocada && <Aviso tom="certo">Senha trocada. Entrando…</Aviso>}

      <CampoDeSenha
        id="senha-nova"
        label="Senha nova"
        placeholder="Mínimo 6 caracteres"
        value={senha}
        onChange={(evento) => setSenha(evento.target.value)}
        autoComplete="new-password"
      />
      <CampoDeSenha
        id="senha-repetida"
        label="Repita a senha"
        value={repetida}
        onChange={(evento) => setRepetida(evento.target.value)}
        autoComplete="new-password"
      />
      <div>
        <Button type="submit" className="w-full" loading={ocupado}>
          Salvar senha
        </Button>
        <Link href="/login" className={`mt-2 ${LINK_DE_TEXTO}`}>
          Voltar para entrar
        </Link>
      </div>
    </form>
  );
}
