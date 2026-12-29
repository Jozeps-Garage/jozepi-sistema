"use client";

import type { Icon } from "@phosphor-icons/react";
import {
  CalendarBlank,
  CaretLeft,
  ChartBar,
  ClipboardText,
  CurrencyDollar,
  Package,
  DotsThreeOutline,
  GearSix,
  SquaresFour,
  UsersThree,
  Wrench,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { UserMenu } from "./user-menu";
import { JozepsLogo } from "@/components/ui/jozeps-logo";

const NAV_ICON_SIZE = 22;
const NAV_ICON_WEIGHT = "light" as const;

/** Mesma curva e duração do recolher da sidebar, para tudo andar junto. */
export const SIDEBAR_REVEAL =
  "transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]";

/** Texto que só existe com a sidebar aberta. */
export function sidebarLabelClass(expanded: boolean) {
  return `${SIDEBAR_REVEAL} ${
    expanded ? "translate-x-0 opacity-100" : "translate-x-2 opacity-0"
  }`;
}

function SidebarNavIcon({
  icon: IconComponent,
  isActive,
}: {
  icon: Icon;
  isActive: boolean;
}) {
  return (
    <IconComponent
      size={NAV_ICON_SIZE}
      weight={NAV_ICON_WEIGHT}
      className={isActive ? "text-white" : "text-white opacity-60"}
      aria-hidden
    />
  );
}

interface NavItem {
  name: string;
  href: string;
  icon: Icon;
  /** Para o botão da barra de baixo, quando o nome inteiro não cabe nele. */
  curto?: string;
}

const navigation: NavItem[] = [
  { name: "Início", href: "/", icon: SquaresFour },
  { name: "Agenda", href: "/agenda", icon: CalendarBlank },
  { name: "Orçamentos", href: "/orcamentos", icon: ClipboardText },
  { name: "Clientes", href: "/clientes", icon: UsersThree },
  { name: "Serviços", href: "/servicos", icon: Wrench },
  { name: "Produtos", href: "/produtos", icon: Package },
  { name: "Financeiro", href: "/financeiro", icon: CurrencyDollar },
  { name: "Relatórios", href: "/relatorios", icon: ChartBar },
];

/**
 * Quem fica na barra de baixo do celular.
 *
 * Os oito itens não cabem: cada um precisa de ~76px para o rótulo não cortar,
 * o que dá 664px numa tela de 375px. A barra virava um rolável horizontal sem
 * nada indicando isso, e metade das páginas ficava escondida à direita — era
 * preciso arrastar a barra de lado para achar o Financeiro. Quatro mais
 * "Mais" cabem repartindo a largura, e o resto sai da adivinhação e vira uma
 * lista com nome e ícone.
 */
const MOBILE_PRIMARY_HREFS = ["/", "/agenda", "/clientes", "/financeiro"];

/**
 * No computador, a engrenagem fica no rodapé do menu. No celular esse rodapé
 * não existe, e não havia por onde chegar às Configurações nem sair da conta.
 */
const MOBILE_SETTINGS: NavItem = {
  name: "Configurações",
  href: "/configuracoes",
  icon: GearSix,
  curto: "Config.",
};

interface SidebarProps {
  expanded: boolean;
  onToggle: () => void;
  userEmail: string;
  userName?: string;
  avatarUrl?: string | null;
}

export function Sidebar({
  expanded,
  onToggle,
  userEmail,
  userName,
  avatarUrl,
}: SidebarProps) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  // Navegar fecha a folha: ela vive fora do fluxo da página, e o Next troca a
  // tela por baixo sem desmontar a barra.
  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  function isCurrent(href: string) {
    return href === "/" ? pathname === "/" : pathname.startsWith(href);
  }

  const primaryNavigation = navigation.filter((item) =>
    MOBILE_PRIMARY_HREFS.includes(item.href)
  );
  const secondaryNavigation = [
    ...navigation.filter((item) => !MOBILE_PRIMARY_HREFS.includes(item.href)),
    MOBILE_SETTINGS,
  ];
  const secondaryActive = secondaryNavigation.find((item) =>
    isCurrent(item.href)
  );

  return (
    <>
      <aside
        className={`fixed inset-y-0 left-0 z-50 hidden flex-col overflow-hidden bg-sidebar shadow-card transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] md:flex ${
          expanded ? "w-64" : "w-20"
        }`}
      >
        <div className="flex h-20 items-center px-3">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            aria-label={expanded ? "Recolher menu" : "Expandir menu"}
            title={expanded ? "Recolher menu" : "Expandir menu"}
            className="relative flex h-14 w-full items-center justify-center rounded-lg text-white transition-colors duration-300 hover:bg-sidebar-hover"
          >
            {/* Um logo só, no meio do menu, crescendo no mesmo tempo e na mesma
                curva em que o menu abre: assim ele nunca sai do centro. Eram
                dois empilhados, um apagando enquanto o outro entrava de lado.

                Fechado, a linha de baixo some e deixa um vão; o translate desce
                a marca meio vão (52,7 de 324,4) para ela ficar no meio. */}
            <JozepsLogo
              recolhido={!expanded}
              className={`shrink-0 text-white transition-[width,translate] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                expanded ? "w-40 translate-y-0" : "w-14 translate-y-[16.25%]"
              }`}
            />
            <CaretLeft
              size={16}
              weight={NAV_ICON_WEIGHT}
              className={`absolute right-2 text-white transition-opacity duration-300 ${
                expanded ? "opacity-50" : "opacity-0"
              }`}
              aria-hidden
            />
          </button>
        </div>

        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {navigation.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.name}
                href={item.href}
                title={item.name}
                className={`flex h-11 items-center rounded-lg px-3 text-sm font-medium transition-colors duration-300 ${
                  isActive
                    ? "bg-sidebar-active text-white shadow-[inset_2px_0_0_var(--premium)]"
                    : "text-white/70 hover:bg-sidebar-hover hover:text-white"
                }`}
              >
                <span className="flex w-8 shrink-0 justify-center">
                  <SidebarNavIcon icon={item.icon} isActive={isActive} />
                </span>
                <span
                  className={`ml-3 whitespace-nowrap ${sidebarLabelClass(
                    expanded
                  )}`}
                >
                  {item.name}
                </span>
              </Link>
            );
          })}
        </nav>

        <UserMenu
          expanded={expanded}
          email={userEmail}
          fullName={userName}
          avatarUrl={avatarUrl}
        />
      </aside>

      <nav
        className="fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-sidebar/95 px-2 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-2 shadow-card backdrop-blur md:hidden"
        aria-label="Navegação principal"
      >
        {/* Sem largura mínima e sem rolagem: os cinco repartem a tela, então
            nada escapa para fora por mais estreito que seja o aparelho. */}
        <div className="flex gap-1">
          {primaryNavigation.map((item) => {
            const isActive = isCurrent(item.href);

            return (
              <Link
                key={item.name}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center rounded-lg px-1 text-[11px] font-semibold transition-colors ${
                  isActive
                    ? "border-t-2 border-premium bg-sidebar-active text-white shadow-card"
                    : "text-white/65 hover:bg-sidebar-hover hover:text-white"
                }`}
              >
                <SidebarNavIcon icon={item.icon} isActive={isActive} />
                <span className="mt-1 w-full truncate text-center">
                  {item.name}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            aria-label={`Mais páginas${
              secondaryActive ? `: ${secondaryActive.name}` : ""
            }`}
            className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center rounded-lg px-1 text-[11px] font-semibold transition-colors ${
              secondaryActive
                ? "border-t-2 border-premium bg-sidebar-active text-white shadow-card"
                : "text-white/65 hover:bg-sidebar-hover hover:text-white"
            }`}
          >
            <SidebarNavIcon
              icon={secondaryActive?.icon ?? DotsThreeOutline}
              isActive={Boolean(secondaryActive)}
            />
            {/* Estando numa página de dentro, o botão mostra o nome dela: sem
                isso não há como saber onde se está pelo rodapé. */}
            <span className="mt-1 w-full truncate text-center">
              {secondaryActive?.curto ?? secondaryActive?.name ?? "Mais"}
            </span>
          </button>
        </div>
      </nav>

      <BottomSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Mais páginas"
        description="O que não coube na barra de baixo"
      >
        <div className="grid grid-cols-2 gap-3 pb-2">
          {secondaryNavigation.map((item) => {
            const isActive = isCurrent(item.href);

            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => setMoreOpen(false)}
                aria-current={isActive ? "page" : undefined}
                className={`tap-press flex min-h-24 flex-col items-center last:odd:col-span-2 justify-center gap-2 rounded-lg border p-4 text-sm font-semibold transition-colors ${
                  isActive
                    ? "border-premium bg-sidebar text-white"
                    : "border-border bg-card text-foreground hover:border-premium/40"
                }`}
              >
                <item.icon
                  size={26}
                  weight="light"
                  className={isActive ? "text-white" : "text-muted"}
                  aria-hidden
                />
                <span className="w-full truncate text-center">{item.name}</span>
              </Link>
            );
          })}
        </div>
      </BottomSheet>
    </>
  );
}
