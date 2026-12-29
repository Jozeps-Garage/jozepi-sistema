import { redirect } from "next/navigation";
import { Configuracoes } from "@/components/settings/configuracoes";
import { createClient } from "@/lib/supabase/server";

export default async function ConfiguracoesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .single();

  return (
    <Configuracoes
      perfil={{
        userId: user.id,
        email: user.email ?? "",
        nome: profile?.full_name ?? "",
        fotoUrl:
          typeof user.user_metadata.avatar_url === "string"
            ? user.user_metadata.avatar_url
            : null,
      }}
    />
  );
}
