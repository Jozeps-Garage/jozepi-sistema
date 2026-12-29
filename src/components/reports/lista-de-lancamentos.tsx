"use client";

import { useState } from "react";
import { CaretDown, CaretUp, Check, FilePdf } from "@phosphor-icons/react";
import { Alternador } from "@/components/reports/alternador";
import { Button } from "@/components/ui/button";
import { CampoDeBusca } from "@/components/ui/campo-de-busca";
import { formatShortDate } from "@/lib/reports/date-range";
import { formatSequentialNumber } from "@/lib/reports/sequential-number";
import type { ReportTransactionRow } from "@/lib/reports/types";
import { combinaComBusca, dataParaBusca, valorParaBusca } from "@/lib/utils/busca";
import { cn } from "@/lib/utils/cn";
import { formatCurrency } from "@/lib/utils/format";

/** Data, número, quem e o quê, categoria, valor e o comprovante. */
const COLUNAS =
  "@3xl:grid-cols-[5.75rem_4.25rem_minmax(0,1fr)_8.5rem_7.5rem_1.5rem]";

/** Quantas linhas aparecem antes de "Ver todos". */
const PREVIA = 15;

type Tipo = "tudo" | "receita" | "despesa";
type Coluna = "data" | "numero" | "nome" | "valor";

const TIPOS = [
  { value: "tudo", label: "Tudo" },
  { value: "receita", label: "Receitas" },
  { value: "despesa", label: "Despesas" },
] as const;

/** Na despesa, o que foi comprado diz mais do que o fornecedor, que pode nem
 *  existir. */
function nomeDaLinha(row: ReportTransactionRow) {
  return row.type === "receita" ? row.clientName : row.description;
}

function comparar(a: ReportTransactionRow, b: ReportTransactionRow, coluna: Coluna) {
  const numero = (a.sequentialNumber ?? 0) - (b.sequentialNumber ?? 0);
  if (coluna === "numero") return numero;
  if (coluna === "nome") return nomeDaLinha(a).localeCompare(nomeDaLinha(b), "pt-BR");
  if (coluna === "valor") return a.amount - b.amount;
  return (
    a.date.localeCompare(b.date) || a.feitoEm.localeCompare(b.feitoEm) || numero
  );
}

function Titulo({
  coluna,
  ordem,
  onOrdenar,
  aDireita = false,
  children,
}: {
  coluna: Coluna;
  ordem: { coluna: Coluna; crescente: boolean };
  onOrdenar: (coluna: Coluna) => void;
  aDireita?: boolean;
  children: React.ReactNode;
}) {
  const ativa = ordem.coluna === coluna;
  const Seta = ordem.crescente ? CaretUp : CaretDown;
  return (
    <button
      type="button"
      onClick={() => onOrdenar(coluna)}
      className={cn(
        "flex items-center gap-1 py-3 transition-colors hover:text-foreground",
        aDireita && "justify-end",
        ativa && "text-foreground"
      )}
    >
      {children}
      {ativa && <Seta size={12} weight="bold" aria-hidden />}
    </button>
  );
}

/**
 * Tudo o que entrou e saiu no período. Tocar numa receita abre o comprovante
 * dela; "Selecionar" junta várias num comprovante só.
 */
export function ListaDeLancamentos({
  rows,
  gerando,
  onAbrir,
  onGerar,
}: {
  rows: ReportTransactionRow[];
  gerando: boolean;
  onAbrir: (row: ReportTransactionRow) => void;
  /** Devolve se deu certo: com erro, o que foi marcado continua marcado. */
  onGerar: (rows: ReportTransactionRow[]) => Promise<boolean>;
}) {
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState<Tipo>("tudo");
  const [ordem, setOrdem] = useState({ coluna: "data" as Coluna, crescente: false });
  const [todos, setTodos] = useState(false);
  const [selecionando, setSelecionando] = useState(false);
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());

  const temOsDois =
    rows.some((row) => row.type === "receita") &&
    rows.some((row) => row.type === "despesa");
  // No modo de seleção só receita aparece: comprovante é de serviço prestado.
  const tipoValido: Tipo = selecionando ? "receita" : temOsDois ? tipo : "tudo";
  const doTipo = rows.filter(
    (row) => tipoValido === "tudo" || row.type === tipoValido
  );
  const achadas = doTipo
    .filter((row) =>
      combinaComBusca(
        [
          row.clientName,
          row.description,
          row.category,
          formatSequentialNumber(row.type, row.sequentialNumber),
          valorParaBusca(row.amount),
          dataParaBusca(row.date),
          row.feitoEm !== row.date ? dataParaBusca(row.feitoEm) : null,
        ],
        busca
      )
    )
    .sort((a, b) => comparar(a, b, ordem.coluna) * (ordem.crescente ? 1 : -1));
  const visiveis = todos ? achadas : achadas.slice(0, PREVIA);

  // Pelas linhas do período, e não pelos ids: trocar o mês não pode deixar
  // marcado o que não está mais na tela.
  const marcadas = rows.filter((row) => row.type === "receita" && ids.has(row.id));
  const totalMarcado = marcadas.reduce((total, row) => total + row.amount, 0);

  function ordenar(coluna: Coluna) {
    setOrdem((atual) =>
      atual.coluna === coluna
        ? { coluna, crescente: !atual.crescente }
        : { coluna, crescente: coluna === "nome" }
    );
  }

  function marcar(id: string) {
    setIds((atuais) => {
      const novos = new Set(atuais);
      if (!novos.delete(id)) novos.add(id);
      return novos;
    });
  }

  function pararDeSelecionar() {
    setSelecionando(false);
    setIds(new Set());
  }

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="section-title">Lançamentos</h2>
        {!selecionando && rows.some((row) => row.type === "receita") && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => setSelecionando(true)}
            title="Junta vários serviços num comprovante só"
          >
            Selecionar
          </Button>
        )}
      </div>

      {selecionando && (
        <div className="sticky top-2 z-20 mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[0.875rem] border border-primary/30 bg-card px-4 py-3 shadow-card-hover">
          <p className="min-w-0 flex-1 basis-56 text-sm text-foreground" aria-live="polite">
            {marcadas.length === 0 ? (
              "Toque nos serviços que vão no comprovante."
            ) : (
              <>
                <span className="font-semibold">
                  {marcadas.length} {marcadas.length === 1 ? "marcado" : "marcados"}
                </span>
                , {formatCurrency(totalMarcado)}
              </>
            )}
          </p>
          <div className="flex w-full gap-2 sm:w-auto">
            <Button
              type="button"
              variant="secondary"
              onClick={pararDeSelecionar}
              className="flex-1 sm:flex-none"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={async () => {
                if (await onGerar(marcadas)) pararDeSelecionar();
              }}
              disabled={marcadas.length === 0}
              loading={gerando}
              className="flex-1 whitespace-nowrap sm:flex-none"
            >
              Gerar comprovante
            </Button>
          </div>
        </div>
      )}

      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <CampoDeBusca
          valor={busca}
          onChange={setBusca}
          placeholder="Cliente, serviço, valor ou data"
          rotulo="Buscar lançamento por cliente, serviço, fornecedor, valor, data ou número"
          achados={achadas.length}
          total={doTipo.length}
        />
        {temOsDois && !selecionando && (
          <Alternador
            rotulo="Mostrar"
            opcoes={TIPOS}
            valor={tipoValido}
            onChange={setTipo}
          />
        )}
      </div>

      <div className="@container overflow-hidden rounded-[0.875rem] border border-border/65 bg-card shadow-card">
        {achadas.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">
            Nada encontrado para “{busca.trim()}”.
          </p>
        ) : (
          <>
            <div
              className={cn(
                "hidden gap-x-4 border-b border-border/70 px-5 text-xs font-medium text-muted @3xl:grid",
                COLUNAS
              )}
            >
              <Titulo coluna="data" ordem={ordem} onOrdenar={ordenar}>
                Pago em
              </Titulo>
              <Titulo coluna="numero" ordem={ordem} onOrdenar={ordenar}>
                Nº
              </Titulo>
              <Titulo coluna="nome" ordem={ordem} onOrdenar={ordenar}>
                Cliente ou despesa
              </Titulo>
              <span className="py-3">Categoria</span>
              <Titulo coluna="valor" ordem={ordem} onOrdenar={ordenar} aDireita>
                Valor
              </Titulo>
              <span className="sr-only">Comprovante</span>
            </div>
            {visiveis.map((row) => {
              const receita = row.type === "receita";
              const marcada = ids.has(row.id);
              const detalhe = [
                receita ? row.description : row.clientName,
                row.feitoEm !== row.date
                  ? `${receita ? "feito" : "lançada"} em ${formatShortDate(row.feitoEm)}`
                  : null,
              ]
                .filter(Boolean)
                .join(" · ");

              return (
                <article
                  key={row.id}
                  className={cn(
                    "relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-border/60 px-4 py-3 last:border-b-0 @3xl:px-5 @3xl:py-2.5",
                    receita && "transition-colors hover:bg-background",
                    selecionando && marcada && "bg-primary/5",
                    COLUNAS
                  )}
                >
                  <p className="hidden text-sm tabular-nums text-muted @3xl:block">
                    {formatShortDate(row.date)}
                  </p>
                  <p className="hidden text-sm tabular-nums text-muted @3xl:block">
                    {formatSequentialNumber(row.type, row.sequentialNumber)}
                  </p>
                  <div className="row-span-2 min-w-0 @3xl:row-span-1">
                    <h3 className="text-base font-semibold text-foreground @3xl:text-sm">
                      {receita ? (
                        <button
                          type="button"
                          onClick={() => (selecionando ? marcar(row.id) : onAbrir(row))}
                          aria-pressed={selecionando ? marcada : undefined}
                          aria-label={
                            selecionando
                              ? undefined
                              : `Abrir comprovante de ${row.clientName}`
                          }
                          title={selecionando ? undefined : "Abrir comprovante"}
                          className="text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary/40"
                        >
                          {row.clientName}
                        </button>
                      ) : (
                        row.description
                      )}
                    </h3>
                    {detalhe && (
                      <p className="mt-0.5 text-sm text-muted first-letter:uppercase">
                        {detalhe}
                      </p>
                    )}
                    <p className="mt-0.5 text-sm tabular-nums text-muted @3xl:hidden">
                      {formatShortDate(row.date)} · {row.category}
                    </p>
                  </div>
                  <p className="hidden truncate text-sm text-muted @3xl:block">
                    {row.category}
                  </p>
                  <p
                    className={cn(
                      "self-start whitespace-nowrap text-right text-base font-semibold tabular-nums @3xl:self-auto @3xl:text-sm",
                      receita ? "text-success" : "text-foreground"
                    )}
                  >
                    {formatCurrency(receita ? row.amount : -row.amount)}
                  </p>
                  {receita &&
                    (selecionando ? (
                      <span
                        aria-hidden
                        className={cn(
                          "flex h-5 w-5 items-center justify-center self-end justify-self-end rounded border @3xl:self-auto",
                          marcada
                            ? "border-primary bg-primary text-white"
                            : "border-muted/50 bg-card"
                        )}
                      >
                        {marcada && <Check size={12} weight="bold" />}
                      </span>
                    ) : (
                      <FilePdf
                        size={18}
                        weight="light"
                        className="self-end justify-self-end text-muted @3xl:self-auto"
                        aria-hidden
                      />
                    ))}
                </article>
              );
            })}
            {achadas.length > PREVIA && (
              <button
                type="button"
                onClick={() => setTodos((atual) => !atual)}
                className="min-h-11 w-full border-t border-border/60 text-sm font-medium text-primary transition-colors hover:bg-background"
              >
                {todos ? "Mostrar menos" : `Ver todos os ${achadas.length} lançamentos`}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
