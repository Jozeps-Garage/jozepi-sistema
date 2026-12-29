"use client";

import { useEffect } from "react";
import Link from "next/link";
import {
  CalendarPlus,
  PencilSimple,
  Plus,
  Trash,
  WhatsappLogo,
  X,
} from "@phosphor-icons/react";
import { useBodyScrollLock } from "@/lib/utils/body-scroll-lock";
import { formatDocument } from "@/lib/utils/document";
import { formatDate, formatPhone, getWhatsAppUrl } from "@/lib/utils/format";
import { vehicleName } from "@/lib/vehicles/format";
import type { Client, Vehicle } from "@/types/client";

export const FICHA_SAIDA_MS = 200;

const BOTAO_SECUNDARIO =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-background focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:min-h-10";
const BOTAO_ICONE =
  "flex h-10 w-10 items-center justify-center rounded-lg text-muted transition-colors disabled:opacity-50 sm:h-9 sm:w-9";

/**
 * Tudo do cliente num lugar só: contato, carros e o que dá para fazer com ele.
 *
 * Antes cada linha da lista tinha cinco ícones, e o painel que abria mostrava
 * só os carros. Excluir também veio para cá: apaga os agendamentos junto, e
 * não é coisa para ficar a um toque de distância na lista.
 */
export function FichaDoCliente({
  client,
  ultimoServico,
  fechando,
  excluindoVeiculoId,
  onFechar,
  onEditar,
  onExcluir,
  onAdicionarVeiculo,
  onEditarVeiculo,
  onExcluirVeiculo,
}: {
  client: Client;
  ultimoServico?: string;
  fechando: boolean;
  excluindoVeiculoId: string | null;
  onFechar: () => void;
  onEditar: () => void;
  onExcluir: () => void;
  onAdicionarVeiculo: () => void;
  onEditarVeiculo: (vehicle: Vehicle) => void;
  onExcluirVeiculo: (vehicle: Vehicle) => void;
}) {
  useBodyScrollLock(true);

  useEffect(() => {
    function aoTeclar(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      // Com formulário ou confirmação por cima, o Esc não é da ficha.
      const abertos = document.querySelectorAll('[aria-modal="true"]').length;
      if (abertos === 1) onFechar();
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  const vehicles = client.vehicles ?? [];
  // Só o que está preenchido: uma ficha cheia de "não informado" não diz nada.
  const dados = [
    client.phone && {
      nome: "Telefone",
      valor: (
        <a
          href={`tel:${client.phone.replace(/\D/g, "")}`}
          className="underline-offset-2 hover:underline"
        >
          {formatPhone(client.phone)}
        </a>
      ),
    },
    client.document && {
      nome: "CPF ou CNPJ",
      valor: formatDocument(client.document),
    },
    client.email && { nome: "E-mail", valor: client.email },
    { nome: "Cliente desde", valor: formatDate(client.created_at) },
  ].filter((item) => Boolean(item)) as { nome: string; valor: React.ReactNode }[];

  return (
    <div className="fixed inset-0 z-[90] flex justify-end">
      <div
        className={`absolute inset-0 bg-foreground/25 backdrop-blur-sm ${
          fechando ? "ficha-fundo-sai" : "ficha-fundo-entra"
        }`}
        onClick={onFechar}
        aria-hidden
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Ficha de ${client.name}`}
        className={`relative flex h-full w-full max-w-md flex-col overflow-y-auto overscroll-contain border-l border-border/65 bg-card pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] shadow-2xl ${
          fechando ? "ficha-sai" : "ficha-entra"
        }`}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div className="min-w-0">
            <h2 className="break-words text-xl font-semibold tracking-tight text-foreground">
              {client.name}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {ultimoServico
                ? `Último serviço em ${formatDate(ultimoServico)}`
                : "Nunca atendido"}
            </p>
            {client.pre_cadastro && (
              <p className="mt-1 text-sm font-medium text-warning">
                Cadastro incompleto
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onFechar}
            className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:text-foreground"
            aria-label="Fechar ficha"
          >
            <X size={18} weight="light" aria-hidden />
          </button>
        </div>

        <div className="mt-4 grid auto-cols-fr grid-flow-col gap-2 px-5">
          <Link
            href={`/agenda?clientId=${client.id}`}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-sm font-medium text-white shadow-card transition-colors hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:min-h-10"
          >
            <CalendarPlus size={16} weight="light" aria-hidden />
            Agendar
          </Link>
          {client.phone && (
            <a
              href={getWhatsAppUrl(client.phone)}
              target="_blank"
              rel="noopener noreferrer"
              className={BOTAO_SECUNDARIO}
            >
              <WhatsappLogo size={16} weight="light" aria-hidden />
              WhatsApp
            </a>
          )}
          <button type="button" onClick={onEditar} className={BOTAO_SECUNDARIO}>
            <PencilSimple size={16} weight="light" aria-hidden />
            Editar
          </button>
        </div>

        <div className="mt-5 border-t border-border/70 px-5 pt-4">
          <dl className="space-y-2">
            {dados.map((item) => (
              <div
                key={item.nome}
                className="flex items-baseline justify-between gap-4"
              >
                <dt className="shrink-0 text-sm text-muted">{item.nome}</dt>
                <dd className="min-w-0 break-words text-right text-sm font-medium tabular-nums text-foreground">
                  {item.valor}
                </dd>
              </div>
            ))}
          </dl>
          {client.notes && (
            <p className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-background px-3 py-2.5 text-sm text-foreground">
              {client.notes}
            </p>
          )}
        </div>

        <div className="mt-5 border-t border-border/70 px-5 pt-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-foreground">
              Veículos
              {vehicles.length > 1 && (
                <span className="ml-1.5 text-sm font-normal text-muted">
                  {vehicles.length}
                </span>
              )}
            </h3>
            <button
              type="button"
              onClick={onAdicionarVeiculo}
              className="-mr-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-primary transition-colors hover:bg-background sm:min-h-9"
            >
              <Plus size={14} weight="light" aria-hidden />
              Adicionar
            </button>
          </div>

          {vehicles.length === 0 ? (
            <p className="py-2 text-sm text-muted">Nenhum veículo cadastrado.</p>
          ) : (
            <ul className="divide-y divide-border/60">
              {vehicles.map((vehicle) => {
                const nome = vehicleName(vehicle);
                return (
                  <li key={vehicle.id} className="flex items-center gap-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-medium text-foreground">
                        {nome}
                      </p>
                      <p className="mt-0.5 text-sm text-muted">
                        {vehicle.plate?.trim() || (
                          <span className="text-warning">Sem placa</span>
                        )}
                        {vehicle.year ? ` · ${vehicle.year}` : ""}
                      </p>
                    </div>
                    <div className="-mr-2 flex shrink-0 items-center">
                      <button
                        type="button"
                        onClick={() => onEditarVeiculo(vehicle)}
                        className={`${BOTAO_ICONE} hover:bg-background hover:text-foreground`}
                        title="Editar veículo"
                        aria-label={`Editar ${nome}`}
                      >
                        <PencilSimple size={16} weight="light" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => onExcluirVeiculo(vehicle)}
                        disabled={excluindoVeiculoId === vehicle.id}
                        className={`${BOTAO_ICONE} hover:bg-danger/10 hover:text-danger`}
                        title="Excluir veículo"
                        aria-label={`Excluir ${nome}`}
                      >
                        <Trash size={16} weight="light" aria-hidden />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <button
          type="button"
          onClick={onExcluir}
          className="mx-auto mb-5 mt-6 flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted transition-colors hover:text-danger sm:min-h-10"
        >
          <Trash size={14} weight="light" aria-hidden />
          Excluir cliente
        </button>
      </aside>

      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          .ficha-fundo-entra { animation: ficha-fundo 220ms ease-out both; }
          .ficha-fundo-sai { animation: ficha-fundo-some ${FICHA_SAIDA_MS}ms ease-in both; }
          .ficha-entra { animation: ficha-desliza 260ms cubic-bezier(0.32, 0.72, 0, 1) backwards; }
          .ficha-sai { animation: ficha-some ${FICHA_SAIDA_MS}ms ease-in both; }
        }

        @keyframes ficha-fundo {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        /* Nome próprio: com o mesmo nome a animação não recomeça na saída. */
        @keyframes ficha-fundo-some {
          to { opacity: 0; }
        }

        @keyframes ficha-desliza {
          from { opacity: 0; transform: translateX(2rem); }
        }

        @keyframes ficha-some {
          to { opacity: 0; transform: translateX(2rem); }
        }
      `}</style>
    </div>
  );
}
