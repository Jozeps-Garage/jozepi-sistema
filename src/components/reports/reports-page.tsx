"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FilePdf, FileXls } from "@phosphor-icons/react";
import { MetricStrip } from "@/components/finance/metric-strip";
import { Header } from "@/components/layout/header";
import { ListaDeLancamentos } from "@/components/reports/lista-de-lancamentos";
import { ReportsAnalysis } from "@/components/reports/reports-analysis";
import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import { fetchReportsSourceData } from "@/lib/reports/data";
import {
  dateKey,
  getReportRange,
  isDateInRange,
  rotuloDoPeriodo,
  startOfMonth,
  type ReportPeriod,
} from "@/lib/reports/date-range";
import { buildListExportPayload, buildReceiptPayload } from "@/lib/reports/export-data";
import { exportReportsToExcel } from "@/lib/reports/export-excel";
import {
  exportListToPdf,
  exportReceiptToPdf,
  type ReceiptPdfMode,
} from "@/lib/reports/export-pdf";
import { resumir } from "@/lib/reports/linhas";
import type { ReportsSourceData, ReportTransactionRow } from "@/lib/reports/types";
import { createClient } from "@/lib/supabase/client";
import { fetchOwnWorkshop } from "@/lib/supabase/current-profile";
import { DEFAULT_TIME_ZONE, wallClockInTimeZone } from "@/lib/timezone";
import { cn } from "@/lib/utils/cn";
import { formatCurrency } from "@/lib/utils/format";
import { useAoRegistrarRapido } from "@/lib/utils/registro-rapido";

const TODOS = "todos";

const PERIODOS: { value: ReportPeriod; label: string }[] = [
  { value: "today", label: "Hoje" },
  { value: "week", label: "Esta semana" },
  { value: "month", label: "Este mês" },
  { value: "lastMonth", label: "Mês passado" },
  { value: "allTime", label: "Tudo" },
  { value: "custom", label: "Escolher datas" },
];

/** "2 receitas de R$ 300,00" — ou nada, se não houver. */
function emAberto(rows: ReportTransactionRow[], tipo: "receita" | "despesa") {
  const dele = rows.filter((row) => row.type === tipo);
  if (dele.length === 0) return null;
  const valor = dele.reduce((total, row) => total + row.amount, 0);
  return `${dele.length} ${tipo}${dele.length === 1 ? "" : "s"}, ${formatCurrency(valor)}`;
}

export function ReportsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [source, setSource] = useState<ReportsSourceData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exportando, setExportando] = useState<"pdf" | "comprovante" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [period, setPeriod] = useState<ReportPeriod>("month");
  const [customStart, setCustomStart] = useState(dateKey(startOfMonth(new Date())));
  const [customEnd, setCustomEnd] = useState(dateKey(new Date()));
  const [clientId, setClientId] = useState(TODOS);

  const loadData = useCallback(async () => {
    const { workshopId, error: profileError } = await fetchOwnWorkshop(supabase);
    if (profileError || !workshopId) {
      setError(profileError?.message ?? "Oficina não encontrada.");
      return;
    }
    try {
      setSource(await fetchReportsSourceData(workshopId));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível carregar os relatórios."
      );
    }
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  useAoRegistrarRapido(loadData);

  const timeZone = source?.workshop.timezone ?? DEFAULT_TIME_ZONE;
  const range = useMemo(
    () =>
      getReportRange(
        period,
        customStart,
        customEnd,
        wallClockInTimeZone(new Date(), timeZone)
      ),
    [period, customStart, customEnd, timeZone]
  );
  const periodo = rotuloDoPeriodo(period, range);
  const cliente = source?.clients.find((item) => item.id === clientId) ?? null;

  const doPeriodo = useMemo(
    () =>
      (source?.rows ?? []).filter(
        (row) =>
          isDateInRange(row.date, range) &&
          (clientId === TODOS || row.clientId === clientId)
      ),
    [source, range, clientId]
  );
  const pagas = useMemo(() => doPeriodo.filter((row) => row.pagoEm), [doPeriodo]);
  const naoPagas = doPeriodo.filter((row) => !row.pagoEm);
  const pendencias = [emAberto(naoPagas, "receita"), emAberto(naoPagas, "despesa")]
    .filter(Boolean)
    .join(" e ");

  const resumo = resumir(pagas);
  const media = resumo.media === null ? "—" : formatCurrency(resumo.media);

  async function gerarComprovante(rows: ReportTransactionRow[], mode: ReceiptPdfMode) {
    if (!source) return false;
    setExportando("comprovante");
    setExportError(null);
    try {
      await exportReceiptToPdf(
        buildReceiptPayload({ rows, clients: source.clients, workshop: source.workshop }),
        mode
      );
      return true;
    } catch (err) {
      console.error(err);
      setExportError("Não foi possível gerar o comprovante. Tente de novo.");
      return false;
    } finally {
      setExportando(null);
    }
  }

  function dadosDoArquivo(dados: ReportsSourceData) {
    return buildListExportPayload({
      rows: pagas,
      workshop: dados.workshop,
      periodLabel: periodo,
      clientLabel: cliente?.name ?? null,
    });
  }

  async function exportarPdf() {
    if (!source) return;
    setExportando("pdf");
    setExportError(null);
    try {
      await exportListToPdf(dadosDoArquivo(source));
    } catch (err) {
      console.error(err);
      setExportError("Não foi possível gerar o PDF. Tente de novo.");
    } finally {
      setExportando(null);
    }
  }

  function exportarExcel() {
    if (!source) return;
    setExportError(null);
    try {
      exportReportsToExcel(dadosDoArquivo(source));
    } catch (err) {
      console.error(err);
      setExportError("Não foi possível gerar a planilha. Tente de novo.");
    }
  }

  const nadaParaExportar = pagas.length === 0;

  return (
    <>
      <Header
        title="Relatórios"
        description={`${periodo}, pelo dia do serviço`}
        actions={
          <>
            {cliente ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => void gerarComprovante(pagas, "download")}
                disabled={nadaParaExportar}
                loading={exportando === "comprovante"}
                className="flex-1 whitespace-nowrap sm:flex-none"
                title={`Comprovante com todos os serviços de ${cliente.name} no período`}
              >
                <FilePdf size={18} weight="light" aria-hidden />
                Comprovante
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                onClick={() => void exportarPdf()}
                disabled={nadaParaExportar}
                loading={exportando === "pdf"}
                className="flex-1 whitespace-nowrap sm:flex-none"
                title="Baixar o relatório do período em PDF"
              >
                <FilePdf size={18} weight="light" aria-hidden />
                PDF
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={exportarExcel}
              disabled={nadaParaExportar}
              className="flex-1 whitespace-nowrap sm:flex-none"
              title="Baixar os lançamentos do período numa planilha"
            >
              <FileXls size={18} weight="light" aria-hidden />
              Excel
            </Button>
          </>
        }
      />

      <div className="mb-3 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="Período"
          className="hidden gap-1 self-start rounded-[0.875rem] border border-border/65 bg-card p-1 shadow-card sm:flex"
        >
          {PERIODOS.map((opcao) => (
            <button
              key={opcao.value}
              type="button"
              onClick={() => setPeriod(opcao.value)}
              aria-pressed={period === opcao.value}
              className={cn(
                "min-h-10 whitespace-nowrap rounded-[0.625rem] px-3 text-sm font-medium transition-colors xl:px-4",
                period === opcao.value
                  ? "bg-primary text-white"
                  : "text-muted hover:bg-background hover:text-foreground"
              )}
            >
              {opcao.label}
            </button>
          ))}
        </div>
        {/* No celular os seis botões tomavam três linhas antes de qualquer
            número. */}
        <Dropdown
          id="relatorio-periodo"
          ariaLabel="Período"
          value={period}
          options={PERIODOS}
          onChange={(valor) => setPeriod(valor as ReportPeriod)}
          className="sm:hidden"
        />
        <Dropdown
          id="relatorio-cliente"
          ariaLabel="Cliente"
          value={clientId}
          options={[
            { value: TODOS, label: "Todos os clientes" },
            ...(source?.clients ?? []).map((item) => ({
              value: item.id,
              label: item.name,
            })),
          ]}
          onChange={setClientId}
          searchable
          searchPlaceholder="Buscar cliente"
          className="sm:w-64"
        />
      </div>

      {period === "custom" && (
        <div className="mb-3 grid grid-cols-2 gap-3 sm:flex">
          <Input
            label="De"
            type="date"
            value={customStart}
            onChange={(event) => setCustomStart(event.target.value)}
            className="sm:w-44"
          />
          <Input
            label="Até"
            type="date"
            value={customEnd}
            onChange={(event) => setCustomEnd(event.target.value)}
            className="sm:w-44"
          />
        </div>
      )}

      {(error || exportError) && (
        <p
          role="alert"
          className="mb-3 rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger"
        >
          {error ?? exportError}
        </p>
      )}

      {!source ? (
        !error && (
          <div className="rounded-[0.875rem] border border-border/65 bg-card shadow-card">
            <p className="px-5 py-6 text-sm text-muted">Carregando...</p>
          </div>
        )
      ) : (
        <>
          {pagas.length === 0 ? (
            <div className="rounded-[0.875rem] border border-border/65 bg-card shadow-card">
              <p className="px-5 py-6 text-sm text-muted">
                {cliente
                  ? `Nenhum serviço pago de ${cliente.name} neste período.`
                  : "Nada recebido nem pago neste período."}
              </p>
            </div>
          ) : (
            <MetricStrip
              metrics={
                cliente
                  ? [
                      { label: "Gastou", value: formatCurrency(resumo.receitas) },
                      { label: "Atendimentos", value: String(resumo.atendimentos) },
                      { label: "Média por atendimento", value: media },
                    ]
                  : [
                      { label: "Receitas", value: formatCurrency(resumo.receitas) },
                      { label: "Despesas", value: formatCurrency(resumo.despesas) },
                      {
                        label: "Lucro líquido",
                        value: formatCurrency(resumo.lucro),
                        title: "Receitas menos despesas",
                        danger: resumo.lucro < 0,
                      },
                      {
                        label: "Atendimentos",
                        value: String(resumo.atendimentos),
                        hint: resumo.media === null ? undefined : `${media} em média`,
                      },
                    ]
              }
            />
          )}
          {pendencias && (
            <p className="mt-2 px-1 text-sm text-muted">
              Fora da conta, ainda sem pagamento: {pendencias}.
            </p>
          )}
          {pagas.length > 0 && (
            <>
              <div className="mt-3">
                <ReportsAnalysis rows={pagas} mostrarClientes={!cliente} />
              </div>
              {/* A folga embaixo é do botão "+". */}
              <div className="mt-6 sm:mb-16">
                <ListaDeLancamentos
                  rows={pagas}
                  gerando={exportando === "comprovante"}
                  onAbrir={(row) => void gerarComprovante([row], "open")}
                  onGerar={(rows) => gerarComprovante(rows, "download")}
                />
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
