import { cookies } from "next/headers";
import { lerSessao } from "@/lib/supabase/sessao";
import { AppShell } from "@/components/layout/app-shell";
import { lerPosicao, POSICAO_COOKIE } from "@/lib/utils/botao-mais";
import { SIDEBAR_COOKIE } from "@/lib/utils/sidebar-cookie";
import { QuickActionsFab } from "@/components/mobile/quick-actions-fab";
import { redirect } from "next/navigation";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, perfil } = await lerSessao();

  if (!user) {
    redirect("/login");
  }

  const workshopId = perfil?.workshopId ?? null;

  // A sidebar abre no clique e fica assim até o próximo clique; ler o cookie
  // aqui faz o primeiro HTML já sair no estado certo.
  const cookieStore = await cookies();
  const sidebarExpanded = cookieStore.get(SIDEBAR_COOKIE)?.value === "open";
  const posicaoDoBotao = lerPosicao(cookieStore.get(POSICAO_COOKIE)?.value);

  return (
    <AppShell
      defaultExpanded={sidebarExpanded}
      userEmail={user.email ?? ""}
      userName={perfil?.fullName ?? undefined}
      avatarUrl={
        typeof user.user_metadata.avatar_url === "string"
          ? user.user_metadata.avatar_url
          : null
      }
      overlay={
        workshopId ? (
          <QuickActionsFab
            workshopId={workshopId}
            posicaoGuardada={posicaoDoBotao}
          />
        ) : null
      }
    >
      {children}
    </AppShell>
  );
}
