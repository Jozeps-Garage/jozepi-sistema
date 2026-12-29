import { Moldura } from "@/components/auth/moldura";
import { SignupForm } from "@/components/auth/signup-form";
import {
  isMissingInvitesError,
  signupInviteErrorToLoginCode,
  type SignupInviteResult,
} from "@/lib/invites";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function CadastroPage({
  searchParams,
}: {
  searchParams: Promise<{ convite?: string }>;
}) {
  const { convite } = await searchParams;
  const token = convite?.trim() ?? "";
  const supabase = await createClient();

  if (!token) {
    const { data: requiresInvite, error } = await supabase.rpc(
      "signup_requires_invite"
    );

    if (error && isMissingInvitesError(error)) {
      redirect("/login?erro=convite");
    }

    if (error || requiresInvite) {
      redirect("/login?erro=convite");
    }

    return (
      <Moldura
        titulo="Criar conta"
        descricao="Esta é a primeira oficina do sistema. Depois dela, só entra quem tiver convite."
      >
        <SignupForm mode="bootstrap" />
      </Moldura>
    );
  }

  const { data, error } = await supabase.rpc("get_signup_invite", {
    p_token: token,
  });

  // Não conseguir conferir é diferente de o convite não valer.
  if (error) {
    redirect("/login?erro=convite_nao_conferido");
  }

  const invite = (data ?? {}) as SignupInviteResult;

  if (!invite.valid) {
    redirect(`/login?erro=${signupInviteErrorToLoginCode(invite.error)}`);
  }

  return (
    <Moldura
      titulo="Criar conta"
      descricao={
        invite.workshop_name
          ? `Convite para entrar na oficina ${invite.workshop_name}.`
          : undefined
      }
    >
      <SignupForm
        mode="invite"
        inviteToken={token}
        lockedEmail={invite.email ?? null}
      />
    </Moldura>
  );
}
