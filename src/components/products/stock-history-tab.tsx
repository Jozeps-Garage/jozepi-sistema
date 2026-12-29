"use client";

import { useMemo, useState } from "react";
import { ArrowCounterClockwise } from "@phosphor-icons/react";
import { NOME_DO_TIPO } from "@/components/products/campos";
import { CampoDeBusca } from "@/components/ui/campo-de-busca";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  historicoDeBaixas,
  type Atendimento,
  type BaixaDoHistorico,
} from "@/lib/products/historico";
import type { LinhaDeProduto } from "@/lib/products/linhas";
import { formatDuration } from "@/lib/products/stock";
import { combinaComBusca, dataParaBusca, valorParaBusca } from "@/lib/utils/busca";
import { cn } from "@/lib/utils/cn";
import { formatCurrency, formatDate } from "@/lib/utils/format";

/** Produto, preço, entrou, saiu, durou, carros, por carro e desfazer. */
const COLUNAS =
  "@4xl:grid-cols-[minmax(0,1fr)_6.5rem_5.75rem_5.25rem_8rem_3.5rem_6rem_2.25rem]";

type LinhaDoHistorico = BaixaDoHistorico & { linha: LinhaDeProduto };

/** Só o que foge do comum: "Acabou" e uma unidade é a regra. */
function observacoes(
  baixa: LinhaDoHistorico,
  nomeDoServico: ReadonlyMap<string, string>
) {
  const motivo = baixa.movimento.notes?.trim();
  const quantos = baixa.movimento.quantity;
  const nomes = [...baixa.linha.servicos]
    .map((id) => nomeDoServico.get(id))
    .filter((nome): nome is string => Boolean(nome));

  return [
    motivo && !/^acabou\.?$/i.test(motivo) ? motivo : null,
    quantos !== 1 ? `${String(quantos).replace(".", ",")} unidades` : null,
    baixa.usadoDesde !== baixa.entrou
      ? `em uso desde ${formatDate(baixa.usadoDesde)}`
      : null,
    baixa.dias === null ? "a compra está com data de depois da saída" : null,
    nomes.length > 0 && baixa.dias !== null
      ? `carros com ${nomes[0]}${nomes.length > 1 ? ` e mais ${nomes.length - 1}` : ""}`
      : null,
  ].filter(Boolean);
}

/**
 * O que já saiu: quando entrou, quando saiu, quanto durou e quanto custou por
 * carro.
 */
export function StockHistoryTab({
  linhas,
  atendimentos,
  nomeDoServico,
  onDesfazer,
}: {
  linhas: LinhaDeProduto[];
  atendimentos: Atendimento[] | null;
  nomeDoServico: ReadonlyMap<string, string>;
  onDesfazer: (baixa: BaixaDoHistorico, linha: LinhaDeProduto) => Promise<void>;
}) {
  const [busca, setBusca] = useState("");
  const [confirmando, setConfirmando] = useState<LinhaDoHistorico | null>(null);
  const [desfazendo, setDesfazendo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const baixas = useMemo(
    () =>
      linhas
        .flatMap((linha): LinhaDoHistorico[] =>
          historicoDeBaixas(
            linha,
            linha.movimentos,
            atendimentos ?? [],
            linha.servicos
          ).map((baixa) => ({ ...baixa, linha }))
        )
        .sort(
          (a, b) =>
            b.movimento.occurredOn.localeCompare(a.movimento.occurredOn) ||
            b.movimento.createdAt.localeCompare(a.movimento.createdAt)
        ),
    [linhas, atendimentos]
  );
  const achadas = baixas.filter((baixa) =>
    combinaComBusca(
      [
        baixa.linha.name,
        NOME_DO_TIPO[baixa.linha.kind],
        baixa.movimento.notes,
        baixa.valor === null ? null : valorParaBusca(baixa.valor),
        dataParaBusca(baixa.entrou),
        dataParaBusca(baixa.movimento.occurredOn),
      ],
      busca
    )
  );
  const temAproximado = achadas.some(
    (baixa) => baixa.valorAproximado || baixa.entrouAproximado
  );

  async function desfazer() {
    if (!confirmando) return;
    setDesfazendo(true);
    setErro(null);
    try {
      await onDesfazer(confirmando, confirmando.linha);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível desfazer.");
    }
    setConfirmando(null);
    setDesfazendo(false);
  }

  if (baixas.length === 0) {
    return (
      <div className="rounded-[0.875rem] border border-border/65 bg-card shadow-card">
        <p className="px-5 py-6 text-sm text-muted">
          Nada saiu ainda. Quando você der baixa num produto, ele aparece aqui com
          quanto durou e quanto custou por carro.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="mb-3">
        <CampoDeBusca
          valor={busca}
          onChange={setBusca}
          placeholder="Nome, motivo ou data"
          rotulo="Buscar no histórico por nome, motivo, valor ou data"
          achados={achadas.length}
          total={baixas.length}
        />
      </div>

      {erro && (
        <p
          role="alert"
          className="mb-3 rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger"
        >
          {erro}
        </p>
      )}

      <div className="@container overflow-hidden rounded-[0.875rem] border border-border/65 bg-card shadow-card">
        {achadas.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">
            Nada encontrado para “{busca.trim()}”.
          </p>
        ) : (
          <>
            <div
              className={cn(
                "hidden items-center gap-x-4 border-b border-border/70 px-5 py-3 text-xs font-medium text-muted @4xl:grid",
                COLUNAS
              )}
            >
              <span>Produto</span>
              <span className="text-right">Preço</span>
              <span className="text-right">Entrou</span>
              <span className="text-right">Saiu</span>
              <span className="text-right">Durou</span>
              <span className="text-right">Carros</span>
              <span className="text-right">Por carro</span>
              <span className="sr-only">Desfazer</span>
            </div>
            {achadas.map((baixa) => {
              const { movimento, linha } = baixa;
              const notas = observacoes(baixa, nomeDoServico);
              const preco =
                baixa.valor === null
                  ? "—"
                  : `${baixa.valorAproximado ? "≈ " : ""}${formatCurrency(baixa.valor)}`;
              const entrou = `${baixa.entrouAproximado ? "≈ " : ""}${formatDate(baixa.entrou)}`;
              const durou = baixa.dias === null ? "—" : formatDuration(baixa.dias);
              const porCarro =
                baixa.porCarro === null
                  ? "—"
                  : `${baixa.valorAproximado || baixa.entrouAproximado ? "≈ " : ""}${formatCurrency(baixa.porCarro)}`;

              return (
                <article
                  key={movimento.id}
                  className={cn(
                    "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-border/60 px-4 py-3 last:border-b-0 @4xl:px-5 @4xl:py-2",
                    COLUNAS
                  )}
                >
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-foreground @4xl:text-sm">
                      {linha.name}
                    </h3>
                    <div className="text-sm tabular-nums text-muted @4xl:hidden">
                      <p className="mt-0.5">
                        Entrou {entrou}, saiu {formatDate(movimento.occurredOn)}
                      </p>
                      <p className="mt-0.5">
                        {preco}
                        {baixa.dias !== null && ` · ${durou}`}
                        {baixa.carros > 0 &&
                          ` · ${baixa.carros} ${baixa.carros === 1 ? "carro" : "carros"}`}
                      </p>
                      {baixa.porCarro !== null && (
                        <p className="mt-0.5 font-semibold text-foreground">
                          {porCarro} por carro
                        </p>
                      )}
                    </div>
                    {notas.length > 0 && (
                      <p className="mt-0.5 text-xs text-muted first-letter:uppercase">
                        {notas.join(" · ")}
                      </p>
                    )}
                  </div>
                  {[
                    { id: "preco", texto: preco, classe: "text-foreground" },
                    { id: "entrou", texto: entrou, classe: "text-muted" },
                    {
                      id: "saiu",
                      texto: formatDate(movimento.occurredOn),
                      classe: "text-muted",
                    },
                    { id: "durou", texto: durou, classe: "text-foreground" },
                    {
                      id: "carros",
                      texto: atendimentos && baixa.dias !== null ? String(baixa.carros) : "—",
                      classe: "text-muted",
                    },
                    {
                      id: "porCarro",
                      texto: porCarro,
                      classe: "font-semibold text-foreground",
                    },
                  ].map((coluna) => (
                    <p
                      key={coluna.id}
                      className={cn(
                        "hidden whitespace-nowrap text-right text-sm tabular-nums @4xl:block",
                        coluna.classe
                      )}
                    >
                      {coluna.texto}
                    </p>
                  ))}
                  <button
                    type="button"
                    onClick={() => setConfirmando(baixa)}
                    className="-mr-2 flex h-11 w-11 items-center justify-center justify-self-end rounded-lg text-muted transition-colors hover:bg-background hover:text-foreground @4xl:h-8 @4xl:w-8"
                    aria-label={`Desfazer a baixa de ${linha.name}`}
                    title="Desfazer a baixa"
                  >
                    <ArrowCounterClockwise size={16} weight="light" aria-hidden />
                  </button>
                </article>
              );
            })}
          </>
        )}
      </div>
      {/* A folga embaixo é do botão "+". */}
      <p className="mt-2 px-1 text-xs text-muted sm:mb-16">
        Carros: os que passaram pela oficina entre a entrada e a saída.
        {temAproximado &&
          " ≈ é aproximado: sem a compra registrada, valem o preço e o dia do cadastro."}
      </p>

      <ConfirmDialog
        open={confirmando !== null}
        title="Desfazer a baixa"
        description={
          confirmando
            ? `“${confirmando.linha.name}” volta para a lista de produtos e este registro sai do histórico.`
            : ""
        }
        confirmLabel="Desfazer a baixa"
        loading={desfazendo}
        onCancel={() => {
          if (!desfazendo) setConfirmando(null);
        }}
        onConfirm={() => void desfazer()}
      />
    </>
  );
}
