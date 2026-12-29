"use client";

import { useState } from "react";
import { Sidebar } from "@/components/layout/sidebar";
import { InstallHint } from "@/components/mobile/install-hint";
import {
  SIDEBAR_COOKIE,
  SIDEBAR_COOKIE_MAX_AGE,
} from "@/lib/utils/sidebar-cookie";

interface AppShellProps {
  defaultExpanded: boolean;
  userEmail: string;
  userName?: string;
  avatarUrl?: string | null;
  /** Fica fora do `main` por ser flutuante (FAB, diálogos presos na tela). */
  overlay?: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({
  defaultExpanded,
  userEmail,
  userName,
  avatarUrl,
  overlay,
  children,
}: AppShellProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  function toggleSidebar() {
    const next = !expanded;
    setExpanded(next);
    // Cookie, e não localStorage: o layout é server component e lê esse valor
    // para mandar a sidebar já no estado certo no primeiro HTML, sem piscar.
    document.cookie = `${SIDEBAR_COOKIE}=${
      next ? "open" : "closed"
    }; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}; samesite=lax`;
  }

  // dvh, e não vh: no iPhone 100vh conta a barra de endereço como se não
  // existisse, então a página nasce mais alta que a área visível. O pb do
  // `main` abre espaço para a barra de baixo (~77px) somada à faixa do botão
  // de início — os 96px fixos de antes ficavam curtos e ela cobria o fim de
  // toda página.
  return (
    <div
      className="min-h-dvh bg-background"
      // O botão "+" anda pela tela, mas não por cima do menu.
      style={
        { "--menu-lateral": expanded ? "16rem" : "5rem" } as React.CSSProperties
      }
    >
      <Sidebar
        expanded={expanded}
        onToggle={toggleSidebar}
        userEmail={userEmail}
        userName={userName}
        avatarUrl={avatarUrl}
      />
      <main
        className={`pb-[calc(env(safe-area-inset-bottom)+6.5rem)] transition-[padding] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] md:pb-0 ${
          expanded ? "md:pl-64" : "md:pl-20"
        }`}
      >
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 md:px-8 md:py-8">
          <div className="mb-4 md:hidden">
            <InstallHint />
          </div>
          {children}
        </div>
      </main>
      {overlay}
    </div>
  );
}
