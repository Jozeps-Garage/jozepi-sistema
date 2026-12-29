"use client";

import { useMemo, useState } from "react";
import { Alternador } from "@/components/reports/alternador";
import {
  analyzeReports,
  porAtendimentos,
  porQuantidade,
} from "@/lib/reports/analysis";
import type { ReportTransactionRow } from "@/lib/reports/types";
import { cn } from "@/lib/utils/cn";
import { formatCurrency } from "@/lib/utils/format";

/** Quantas linhas aparecem antes de "Ver todos". */
const PREVIA = 8;

type Ordem = "receita" | "quantidade";

interface Item {
  id: string;
  nome: string;
  vezes: number;
  receita: number;
}

function Ranking({
  titulo,
  descricao,
  itens,
  ordem,
  onOrdem,
  rotuloVezes,
  verTodos,
}: {
  titulo: string;
  descricao: string;
  /** Já na ordem escolhida. */
  itens: Item[];
  ordem: Ordem;
  onOrdem: (ordem: Ordem) => void;
  rotuloVezes: string;
  verTodos: string;
}) {
  const [aberto, setAberto] = useState(false);
  const medida = (item: Item) => (ordem === "receita" ? item.receita : item.vezes);
  // A barra compara com o primeiro da lista, que é o mais alto na ordem atual.
  const maior = itens.length > 0 ? medida(itens[0]) : 0;

  return (
    <section className="overflow-hidden rounded-[0.875rem] border border-border/65 bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 pb-2 pt-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground">{titulo}</h2>
          <p className="text-sm text-muted">{descricao}</p>
        </div>
        <Alternador
          rotulo={`Ordem de ${titulo.toLowerCase()}`}
          opcoes={[
            { value: "receita", label: "Por receita" },
            { value: "quantidade", label: rotuloVezes },
          ]}
          valor={ordem}
          onChange={onOrdem}
          className="w-full sm:w-auto"
        />
      </div>
      <ol>
        {(aberto ? itens : itens.slice(0, PREVIA)).map((item) => (
          <li key={item.id} className="px-4 py-2 sm:px-5">
            <div className="flex items-baseline justify-between gap-4">
              <p className="min-w-0 text-sm text-foreground">
                {item.nome}{" "}
                <span className="whitespace-nowrap text-muted tabular-nums">
                  {item.vezes}x
                </span>
              </p>
              <p className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                {formatCurrency(item.receita)}
              </p>
            </div>
            {/* A barra é só proporção dentro da lista: dá para ver quem puxa a
                receita sem ter que comparar número com número. */}
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-border/70">
              <div
                className="h-full rounded-full bg-primary"
                style={{
                  width: `${maior > 0 ? Math.max((medida(item) / maior) * 100, 1) : 0}%`,
                }}
              />
            </div>
          </li>
        ))}
      </ol>
      {itens.length > PREVIA ? (
        <button
          type="button"
          onClick={() => setAberto((atual) => !atual)}
          className="mt-1 min-h-11 w-full border-t border-border/60 text-sm font-medium text-primary transition-colors hover:bg-background"
        >
          {aberto ? "Mostrar menos" : `Ver todos os ${itens.length} ${verTodos}`}
        </button>
      ) : (
        <div className="h-3" />
      )}
    </section>
  );
}

/** O que mais rende e quem mais vem, do período escolhido. */
export function ReportsAnalysis({
  rows,
  mostrarClientes,
}: {
  rows: ReportTransactionRow[];
  /** Falso com um cliente escolhido: a lista teria só ele. */
  mostrarClientes: boolean;
}) {
  const analise = useMemo(() => analyzeReports(rows), [rows]);
  const [ordemServicos, setOrdemServicos] = useState<Ordem>("receita");
  const [ordemClientes, setOrdemClientes] = useState<Ordem>("receita");

  const servicos = (
    ordemServicos === "receita" ? analise.servicos : porQuantidade(analise.servicos)
  ).map((servico) => ({
    id: servico.name,
    nome: servico.name,
    vezes: servico.quantidade,
    receita: servico.receita,
  }));
  const clientes = (
    ordemClientes === "receita" ? analise.clientes : porAtendimentos(analise.clientes)
  ).map((cliente) => ({
    id: cliente.clientId ?? `nome:${cliente.name}`,
    nome: cliente.name,
    vezes: cliente.atendimentos,
    receita: cliente.receita,
  }));
  const feitos = servicos.reduce((total, servico) => total + servico.vezes, 0);

  if (analise.receitaTotal === 0 && servicos.length === 0) return null;

  return (
    <>
      <div
        className={cn(
          "grid items-start gap-3",
          mostrarClientes && servicos.length > 0 && "lg:grid-cols-2"
        )}
      >
        {servicos.length > 0 && (
          <Ranking
            titulo="Serviços"
            descricao={`${feitos} ${feitos === 1 ? "feito" : "feitos"} no período`}
            itens={servicos}
            ordem={ordemServicos}
            onOrdem={setOrdemServicos}
            rotuloVezes="Por quantidade"
            verTodos="serviços"
          />
        )}
        {mostrarClientes && (
          <Ranking
            titulo="Clientes"
            descricao={`${clientes.length} ${clientes.length === 1 ? "atendido" : "atendidos"} no período`}
            itens={clientes}
            ordem={ordemClientes}
            onOrdem={setOrdemClientes}
            rotuloVezes="Por visitas"
            verTodos="clientes"
          />
        )}
      </div>
      {analise.receitaSemServico > 0 && (
        <p className="mt-2 px-1 text-xs text-muted">
          {formatCurrency(analise.receitaSemServico)} da receita não tem serviço
          informado, então fica fora da lista de serviços.
        </p>
      )}
    </>
  );
}
