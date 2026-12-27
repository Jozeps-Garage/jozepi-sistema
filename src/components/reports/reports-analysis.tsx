"use client";

import { useMemo, useState } from "react";
import { CaretDown, CaretUp } from "@phosphor-icons/react";
import {
  analyzeReports,
  porAtendimentos,
  porQuantidade,
  type ClientTally,
  type ServiceTally,
} from "@/lib/reports/analysis";
import type { ReportTransactionRow } from "@/lib/reports/types";
import { formatCurrency } from "@/lib/utils/format";

/** Quantas linhas aparecem antes de "Ver todos". */
const PREVIA = 8;

type Ordem = "receita" | "quantidade";

function BotaoDeOrdem({
  ordem,
  onChange,
  rotuloQuantidade,
}: {
  ordem: Ordem;
  onChange: (ordem: Ordem) => void;
  rotuloQuantidade: string;
}) {
  return (
    <div className="flex shrink-0 rounded-md border border-border p-0.5">
      {(
        [
          ["receita", "Por receita"],
          ["quantidade", rotuloQuantidade],
        ] as const
      ).map(([valor, rotulo]) => (
        <button
          key={valor}
          type="button"
          onClick={() => onChange(valor)}
          aria-pressed={ordem === valor}
          className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
            ordem === valor
              ? "bg-primary text-white"
              : "text-muted hover:text-foreground"
          }`}
        >
          {rotulo}
        </button>
      ))}
    </div>
  );
}

function Linha({
  posicao,
  nome,
  detalhe,
  valor,
  fatia,
}: {
  posicao: number;
  nome: string;
  detalhe: string;
  valor: string;
  fatia: number;
}) {
  return (
    <li className="flex items-center gap-3 py-2">
      <span className="w-5 shrink-0 text-xs font-semibold tabular-nums text-muted">
        {posicao}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{nome}</p>
        <div className="mt-1 flex items-center gap-2">
          {/* A barra é só proporção dentro da lista: dá para ver quem puxa a
              receita sem ter que comparar número com número. */}
          <span className="h-1 flex-1 overflow-hidden rounded-full bg-border">
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: `${Math.max(fatia * 100, 2)}%` }}
            />
          </span>
          <span className="shrink-0 text-xs text-muted">{detalhe}</span>
        </div>
      </div>
      <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
        {valor}
      </span>
    </li>
  );
}

function Cartao({
  titulo,
  descricao,
  vazio,
  total,
  acao,
  children,
}: {
  titulo: string;
  descricao: string;
  vazio: boolean;
  total: number;
  acao?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="card-surface flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-foreground">{titulo}</h2>
          <p className="mt-0.5 text-xs text-muted">{descricao}</p>
        </div>
        {acao}
      </div>
      {vazio ? (
        <p className="py-6 text-center text-xs text-muted">
          Nada no período e filtro selecionados.
        </p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-border">{children}</ul>
          <p className="mt-3 border-t border-border pt-2 text-right text-xs text-muted">
            {total} no total
          </p>
        </>
      )}
    </div>
  );
}

function VerTodos({
  aberto,
  quantidade,
  rotulo,
  onToggle,
}: {
  aberto: boolean;
  quantidade: number;
  rotulo: string;
  onToggle: () => void;
}) {
  if (quantidade <= PREVIA) return null;
  return (
    <button
      type="button"
      onClick={onToggle}
      className="mt-2 flex w-full items-center justify-center gap-1 rounded-md py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/5"
    >
      {aberto ? (
        <>
          <CaretUp size={12} weight="bold" aria-hidden />
          Mostrar menos
        </>
      ) : (
        <>
          <CaretDown size={12} weight="bold" aria-hidden />
          Ver todos os {quantidade} {rotulo}
        </>
      )}
    </button>
  );
}

export function ReportsAnalysis({ rows }: { rows: ReportTransactionRow[] }) {
  const analise = useMemo(() => analyzeReports(rows), [rows]);
  const [ordem, setOrdem] = useState<Ordem>("receita");
  const [ordemClientes, setOrdemClientes] = useState<Ordem>("receita");
  const [todosServicos, setTodosServicos] = useState(false);
  const [todosClientes, setTodosClientes] = useState(false);

  const servicos: ServiceTally[] =
    ordem === "receita" ? analise.servicos : porQuantidade(analise.servicos);
  const clientes: ClientTally[] =
    ordemClientes === "receita"
      ? analise.clientes
      : porAtendimentos(analise.clientes);

  const servicosVisiveis = todosServicos ? servicos : servicos.slice(0, PREVIA);
  const clientesVisiveis = todosClientes ? clientes : clientes.slice(0, PREVIA);

  // A barra compara com o primeiro da lista, que é o mais alto na ordem atual.
  const maiorReceitaServico = servicos[0]?.receita ?? 0;
  const maiorQuantidade = Math.max(...servicos.map((s) => s.quantidade), 0);
  const maiorGastoCliente = Math.max(...clientes.map((c) => c.receita), 0);
  const maiorAtendimentos = Math.max(...clientes.map((c) => c.atendimentos), 0);

  const totalDeServicosFeitos = servicos.reduce((t, s) => t + s.quantidade, 0);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Cartao
        titulo="Serviços"
        descricao={`${totalDeServicosFeitos} ${
          totalDeServicosFeitos === 1 ? "serviço feito" : "serviços feitos"
        } no período`}
        vazio={servicos.length === 0}
        total={servicos.length}
        acao={
          <BotaoDeOrdem
            ordem={ordem}
            onChange={setOrdem}
            rotuloQuantidade="Por quantidade"
          />
        }
      >
        {servicosVisiveis.map((servico, indice) => (
          <Linha
            key={servico.name}
            posicao={indice + 1}
            nome={servico.name}
            detalhe={`${servico.quantidade}x`}
            valor={formatCurrency(servico.receita)}
            fatia={
              ordem === "receita"
                ? maiorReceitaServico > 0
                  ? servico.receita / maiorReceitaServico
                  : 0
                : maiorQuantidade > 0
                  ? servico.quantidade / maiorQuantidade
                  : 0
            }
          />
        ))}
        <VerTodos
          aberto={todosServicos}
          quantidade={servicos.length}
          rotulo="serviços"
          onToggle={() => setTodosServicos((v) => !v)}
        />
      </Cartao>

      <Cartao
        titulo="Clientes"
        descricao={
          ordemClientes === "receita"
            ? "Quem mais gastou na oficina"
            : "Quem mais apareceu na oficina"
        }
        vazio={clientes.length === 0}
        total={clientes.length}
        acao={
          <BotaoDeOrdem
            ordem={ordemClientes}
            onChange={setOrdemClientes}
            rotuloQuantidade="Por visitas"
          />
        }
      >
        {clientesVisiveis.map((cliente, indice) => (
          <Linha
            key={cliente.clientId ?? cliente.name}
            posicao={indice + 1}
            nome={cliente.name}
            detalhe={`${cliente.atendimentos}x`}
            valor={formatCurrency(cliente.receita)}
            fatia={
              ordemClientes === "receita"
                ? maiorGastoCliente > 0
                  ? cliente.receita / maiorGastoCliente
                  : 0
                : maiorAtendimentos > 0
                  ? cliente.atendimentos / maiorAtendimentos
                  : 0
            }
          />
        ))}
        <VerTodos
          aberto={todosClientes}
          quantidade={clientes.length}
          rotulo="clientes"
          onToggle={() => setTodosClientes((v) => !v)}
        />
      </Cartao>

      {analise.receitaSemServico > 0 && (
        <p className="text-xs text-muted lg:col-span-2">
          {formatCurrency(analise.receitaSemServico)} da receita do período veio
          de lançamentos manuais, sem OS por baixo, então não entra na conta por
          serviço — mas entra na dos clientes.
        </p>
      )}
    </div>
  );
}
