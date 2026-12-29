"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Aviso, LINK_DE_TEXTO } from "@/components/auth/moldura";
import { Button } from "@/components/ui/button";
import { CampoDeSenha } from "@/components/ui/campo-de-senha";
import { Input } from "@/components/ui/input";
import { mensagemDeErro } from "@/lib/auth/mensagens";
import { createClient } from "@/lib/supabase/client";
import { forgetOwnWorkshop } from "@/lib/supabase/current-profile";

interface SignupFormProps {
  mode: "invite" | "bootstrap";
  inviteToken?: string;
  lockedEmail?: string | null;
}

export function SignupForm({ mode, inviteToken, lockedEmail }: SignupFormProps) {
  const router = useRouter();
  const [nome, setNome] = useState("");
  const [oficina, setOficina] = useState("");
  const [email, setEmail] = useState(lockedEmail ?? "");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aConfirmar, setAConfirmar] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  function oQueFalta() {
    if (!nome.trim()) return "Informe o seu nome.";
    if (mode === "bootstrap" && !oficina.trim()) return "Informe o nome da oficina.";
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return "Confira o e-mail.";
    if (senha.length < 6) return "A senha precisa ter pelo menos 6 caracteres.";
    return null;
  }

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    if (ocupado) return;
    const falta = oQueFalta();
    setErro(falta);
    if (falta) return;

    setOcupado(true);
    try {
      const { data, error } = await createClient().auth.signUp({
        email: email.trim(),
        password: senha,
        options: {
          data:
            mode === "invite"
              ? { full_name: nome.trim(), invite_token: inviteToken }
              : { full_name: nome.trim(), workshop_name: oficina.trim() },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) throw error;

      // Sem sessão, ou falta confirmar o e-mail ou ele já tinha conta (o
      // Supabase não dá erro, devolve um usuário sem identidade). Mandar para
      // o Início assim caía no login, sem explicação.
      if (!data.session) {
        if (data.user?.identities?.length === 0) {
          setErro("Este e-mail já tem conta. É só entrar com ele.");
        } else {
          setAConfirmar(email.trim());
        }
        setOcupado(false);
        return;
      }

      // Terceira porta de entrada de conta, junto com entrar e sair: o que a
      // aba tiver guardado é de outra pessoa.
      forgetOwnWorkshop();
      router.push("/");
      router.refresh();
    } catch (falha) {
      const texto = String((falha as { message?: string })?.message ?? "").toLowerCase();
      setErro(
        texto.includes("database error") || texto.includes("convite")
          ? "Este convite não vale mais. Peça um link novo para a oficina."
          : mensagemDeErro(falha, "Não consegui criar a conta. Tente de novo.")
      );
      setOcupado(false);
    }
  }

  if (aConfirmar) {
    return (
      <div className="space-y-5">
        <Aviso tom="certo">
          Conta criada. Falta confirmar: abra o link que enviamos para{" "}
          {aConfirmar} e depois entre.
        </Aviso>
        <Link href="/login" className={LINK_DE_TEXTO}>
          Ir para entrar
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-5">
      {erro && <Aviso tom="erro">{erro}</Aviso>}

      <Input
        id="nome"
        label="Seu nome"
        value={nome}
        onChange={(evento) => setNome(evento.target.value)}
        autoComplete="name"
      />

      {mode === "bootstrap" && (
        <Input
          id="oficina"
          label="Nome da oficina"
          value={oficina}
          onChange={(evento) => setOficina(evento.target.value)}
          autoComplete="organization"
        />
      )}

      {/* Sem `name`, como no login: a senha não pode ir para o endereço. */}
      <Input
        id="email"
        label="E-mail"
        type="email"
        value={email}
        onChange={(evento) => setEmail(evento.target.value)}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        disabled={Boolean(lockedEmail)}
      />

      <CampoDeSenha
        id="senha"
        label="Crie uma senha"
        placeholder="Mínimo 6 caracteres"
        value={senha}
        onChange={(evento) => setSenha(evento.target.value)}
        autoComplete="new-password"
      />

      <div>
        <Button type="submit" className="w-full" loading={ocupado}>
          Criar conta
        </Button>
        <Link href="/login" className={`mt-2 ${LINK_DE_TEXTO}`}>
          Já tenho conta
        </Link>
      </div>
    </form>
  );
}
