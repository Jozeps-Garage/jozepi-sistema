"use client";

import { useState } from "react";
import { Cartao } from "@/components/settings/cartao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mensagemDeErro } from "@/lib/auth/mensagens";
import { createClient } from "@/lib/supabase/client";

type Step = "fechado" | "form" | "confirm";

function getFriendlyError(err: unknown, fallback: string) {
  if (err && typeof err === "object" && "status" in err) {
    const status = (err as { status?: number }).status;
    if (status === 429) {
      return "Muitas tentativas. Aguarde alguns instantes e tente novamente.";
    }
  }
  // A mensagem do Supabase vem em inglês: vale a nossa.
  console.error("senha:", err);
  return fallback;
}

export function TrocarSenha({ email }: { email: string }) {
  const [step, setStep] = useState<Step>("fechado");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [code, setCode] = useState("");

  const [checkingCurrent, setCheckingCurrent] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [resending, setResending] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  function resetAll() {
    setStep("fechado");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setCode("");
    setError(null);
    setCodeError(null);
    setResendMessage(null);
  }

  async function sendConfirmationCode() {
    const supabase = createClient();
    const { error: reauthError } = await supabase.auth.reauthenticate();
    if (reauthError) {
      throw reauthError;
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (!currentPassword) {
      setError("Informe a senha atual.");
      return;
    }

    if (newPassword.length < 6) {
      setError("A nova senha precisa ter pelo menos 6 caracteres.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("As senhas não conferem.");
      return;
    }

    setCheckingCurrent(true);

    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password: currentPassword,
      });

      if (signInError) {
        // Sem internet, a senha não está "incorreta".
        setError(
          signInError.code === "invalid_credentials"
            ? "Senha atual incorreta."
            : mensagemDeErro(signInError, "Não consegui conferir a senha. Tente de novo.")
        );
        return;
      }

      await sendConfirmationCode();

      setStep("confirm");
    } catch (err) {
      setError(
        getFriendlyError(
          err,
          "Não foi possível enviar o código de confirmação. Tente novamente."
        )
      );
    } finally {
      setCheckingCurrent(false);
    }
  }

  async function handleConfirm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCodeError(null);
    setResendMessage(null);

    if (!code.trim()) {
      setCodeError("Informe o código recebido por e-mail.");
      return;
    }

    setConfirming(true);

    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
        nonce: code.trim(),
        current_password: currentPassword,
      });

      if (updateError) {
        setCodeError("Código inválido ou expirado. Solicite um novo código.");
        return;
      }

      try {
        await supabase.auth.signOut({ scope: "others" });
      } catch {
        // Não bloqueia o fluxo se não for possível encerrar as outras sessões.
      }

      resetAll();
      setSuccess("Senha atualizada com sucesso.");
    } catch (err) {
      setCodeError(
        getFriendlyError(err, "Não foi possível confirmar a troca de senha.")
      );
    } finally {
      setConfirming(false);
    }
  }

  async function handleResend() {
    setResending(true);
    setCodeError(null);
    setResendMessage(null);

    try {
      await sendConfirmationCode();
      setResendMessage("Enviamos um novo código para o seu e-mail.");
    } catch (err) {
      setCodeError(
        getFriendlyError(err, "Não foi possível reenviar o código.")
      );
    } finally {
      setResending(false);
    }
  }

  if (step === "fechado") {
    return (
      <Cartao
        titulo="Senha"
        descricao={success ?? "Para trocar, você confirma com um código enviado ao seu e-mail."}
        acao={
          <Button
            type="button"
            variant="secondary"
            className="w-full sm:w-auto"
            onClick={() => {
              setSuccess(null);
              setStep("form");
            }}
          >
            Trocar senha
          </Button>
        }
      />
    );
  }

  if (step === "confirm") {
    return (
      <Cartao
        titulo="Confirmar a troca"
        descricao={`Enviamos um código para ${email}. Digite ele aqui para concluir.`}
      >
        <form onSubmit={handleConfirm} noValidate>
          <div className="sm:max-w-xs">
            <Input
              id="senha-codigo"
              label="Código"
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                setCodeError(null);
              }}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
            />
          </div>
          {codeError && (
            <p role="alert" className="mt-3 text-sm text-danger">
              {codeError}
            </p>
          )}
          {resendMessage && (
            <p role="status" className="mt-3 text-sm text-muted">
              {resendMessage}
            </p>
          )}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={resetAll}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="secondary"
              loading={resending}
              onClick={handleResend}
            >
              Enviar outro código
            </Button>
            <Button type="submit" loading={confirming}>
              Concluir troca
            </Button>
          </div>
        </form>
      </Cartao>
    );
  }

  return (
    <Cartao titulo="Trocar senha">
      <form onSubmit={handleSubmit} noValidate>
        {/* O navegador usa este campo para saber de qual conta é a senha. */}
        <input
          type="text"
          name="username"
          value={email}
          autoComplete="username"
          readOnly
          hidden
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            id="senha-atual"
            label="Senha atual"
            type="password"
            value={currentPassword}
            onChange={(event) => {
              setCurrentPassword(event.target.value);
              setError(null);
            }}
            autoComplete="current-password"
            autoFocus
          />
          <Input
            id="senha-nova"
            label="Nova senha"
            type="password"
            value={newPassword}
            onChange={(event) => {
              setNewPassword(event.target.value);
              setError(null);
            }}
            placeholder="Mínimo 6 caracteres"
            autoComplete="new-password"
          />
          <Input
            id="senha-repetida"
            label="Repita a nova"
            type="password"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              setError(null);
            }}
            autoComplete="new-password"
          />
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={resetAll}>
            Cancelar
          </Button>
          <Button type="submit" loading={checkingCurrent}>
            Continuar
          </Button>
        </div>
      </form>
    </Cartao>
  );
}
