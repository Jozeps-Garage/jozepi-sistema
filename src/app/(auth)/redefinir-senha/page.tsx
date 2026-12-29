import { Moldura } from "@/components/auth/moldura";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export default function RedefinirSenhaPage() {
  return (
    <Moldura titulo="Criar senha nova">
      <ResetPasswordForm />
    </Moldura>
  );
}
