"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  CalendarBlank,
  CaretLeft,
  CaretRight,
  Receipt,
  Storefront,
  UserCircle,
  UserPlus,
  WhatsappLogo,
  type Icon,
} from "@phosphor-icons/react";
import { Header } from "@/components/layout/header";
import { ParteAgenda } from "@/components/settings/parte-agenda";
import { ParteConvites } from "@/components/settings/parte-convites";
import { ParteNotaFiscal } from "@/components/settings/parte-nota-fiscal";
import { ParteOficina } from "@/components/settings/parte-oficina";
import { PartePerfil, type Perfil } from "@/components/settings/parte-perfil";
import { ParteWhatsapp } from "@/components/settings/parte-whatsapp";
import { cn } from "@/lib/utils/cn";

const PARTES = [
  { id: "perfil", nome: "Meu perfil", resumo: "Nome, foto, senha e sair", icone: UserCircle },
  { id: "oficina", nome: "Oficina", resumo: "Logo, CNPJ, telefone e endereço", icone: Storefront },
  { id: "agenda", nome: "Agenda", resumo: "Carros ao mesmo tempo e região", icone: CalendarBlank },
  { id: "whatsapp", nome: "WhatsApp", resumo: "Conexão e mensagens automáticas", icone: WhatsappLogo },
  { id: "nota", nome: "Nota fiscal", resumo: "Alíquota do ISS e código do serviço", icone: Receipt },
  { id: "convites", nome: "Convites", resumo: "Dar acesso a outra pessoa", icone: UserPlus },
] as const satisfies readonly { id: string; nome: string; resumo: string; icone: Icon }[];

type ParteId = (typeof PARTES)[number]["id"];

/**
 * As partes ao lado e o conteúdo de uma por vez.
 *
 * Eram oito cartões fechados, um embaixo do outro, mais o perfil numa página só
 * dele. Aqui a parte fica no endereço (?parte=whatsapp), para o voltar do
 * aparelho funcionar. No celular a lista vem primeiro e cada parte abre em cima
 * dela.
 */
export function Configuracoes({ perfil }: { perfil: Perfil }) {
  const pathname = usePathname();
  const pedida = useSearchParams().get("parte");
  const aberta = PARTES.find((p) => p.id === pedida)?.id ?? null;
  // No computador nunca fica sem nada escolhido: começa pelo perfil.
  const atual: ParteId = aberta ?? "perfil";
  const [visitadas, setVisitadas] = useState<ParteId[]>([atual]);
  const veioDaLista = useRef(false);

  // Só carrega a parte quando ela é aberta, e depois a mantém montada: trocar
  // de parte não pode jogar fora o que foi digitado e ainda não foi salvo.
  if (!visitadas.includes(atual)) setVisitadas([...visitadas, atual]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [aberta]);

  function abrir(event: React.MouseEvent, id: ParteId) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    if (id === aberta) return;
    veioDaLista.current = aberta === null;
    // Direto no histórico: é a mesma página, não há o que buscar no servidor.
    window.history.pushState(null, "", `${pathname}?parte=${id}`);
  }

  function voltar() {
    if (veioDaLista.current) window.history.back();
    else window.history.replaceState(null, "", pathname);
    veioDaLista.current = false;
  }

  return (
    <>
      <div className={cn(aberta && "max-md:hidden")}>
        <Header title="Configurações" />
      </div>
      {aberta && (
        <button
          type="button"
          onClick={voltar}
          className="-ml-1 mb-2 flex min-h-11 items-center gap-1 text-sm font-medium text-muted md:hidden"
        >
          <CaretLeft size={16} aria-hidden />
          Configurações
        </button>
      )}

      <div className="md:grid md:grid-cols-[12rem_minmax(0,1fr)] md:items-start md:gap-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10">
        <nav
          aria-label="Partes das configurações"
          className={cn(
            "max-md:overflow-hidden max-md:rounded-[0.875rem] max-md:border max-md:border-border/65 max-md:bg-card max-md:shadow-card md:sticky md:top-8",
            aberta && "max-md:hidden"
          )}
        >
          <ul className="max-md:divide-y max-md:divide-border/70 md:space-y-1">
            {PARTES.map(({ id, nome, resumo, icone: Icone }) => (
              <li key={id}>
                <a
                  href={`${pathname}?parte=${id}`}
                  onClick={(event) => abrir(event, id)}
                  aria-current={id === aberta ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 text-foreground transition-colors md:rounded-lg md:px-3 md:py-2.5",
                    id === atual
                      ? "md:bg-primary md:text-white"
                      : "md:text-muted md:hover:bg-card md:hover:text-foreground"
                  )}
                >
                  <Icone size={22} weight="light" className="shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-medium md:text-sm">{nome}</span>
                    <span className="block truncate text-sm text-muted md:hidden">{resumo}</span>
                  </span>
                  <CaretRight size={16} className="shrink-0 text-muted md:hidden" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className={cn("min-w-0 max-w-3xl", !aberta && "max-md:hidden")}>
          {PARTES.filter((p) => visitadas.includes(p.id)).map(({ id, nome }) => (
            <div key={id} hidden={id !== atual}>
              <h2 className="mb-4 text-2xl font-semibold tracking-tight text-foreground md:sr-only">
                {nome}
              </h2>
              <div className="space-y-4">
                {id === "perfil" && <PartePerfil perfil={perfil} />}
                {id === "oficina" && <ParteOficina />}
                {id === "agenda" && <ParteAgenda />}
                {id === "whatsapp" && <ParteWhatsapp />}
                {id === "nota" && <ParteNotaFiscal />}
                {id === "convites" && <ParteConvites />}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
