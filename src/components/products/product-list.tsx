"use client";

import { useState } from "react";
import { ArrowsDownUp, CaretDown } from "@phosphor-icons/react";
import { NOME_DO_TIPO } from "@/components/products/campos";
import { CampoDeBusca } from "@/components/ui/campo-de-busca";
import {
  ORDENS_DE_PRODUTOS,
  ordenarProdutos,
  type OrdemDeProdutos,
} from "@/lib/products/historico";
import type { LinhaDeProduto } from "@/lib/products/linhas";
import type { StockKind } from "@/lib/products/stock";
import { combinaComBusca, dataParaBusca, valorParaBusca } from "@/lib/utils/busca";
import { cn } from "@/lib/utils/cn";
import { formatCurrency, formatDate } from "@/lib/utils/format";

/** Produto, preço, dia em que entrou e a ação. */
const COLUNAS = "@2xl:grid-cols-[minmax(0,1fr)_7rem_7.5rem_6.5rem]";

const GRUPOS: { id: StockKind; nome: string }[] = [
  { id: "liquido", nome: "Líquidos" },
  { id: "utensilio", nome: "Utensílios" },
  { id: "patrimonio", nome: "Patrimônio" },
];

function proximaOrdem(atual: OrdemDeProdutos): OrdemDeProdutos {
  const posicao = ORDENS_DE_PRODUTOS.findIndex((ordem) => ordem.id === atual);
  return ORDENS_DE_PRODUTOS[(posicao + 1) % ORDENS_DE_PRODUTOS.length].id;
}

/**
 * O que está na prateleira: nome, preço e o dia em que entrou, e mais nada.
 * Quantidade, tamanho e fornecedor estão a um toque, dentro do produto.
 */
export function ProductList({
  linhas,
  onAbrir,
  onBaixa,
  onComprar,
}: {
  linhas: LinhaDeProduto[];
  onAbrir: (linha: LinhaDeProduto) => void;
  onBaixa: (linha: LinhaDeProduto) => void;
  onComprar: (linha: LinhaDeProduto) => void;
}) {
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState<OrdemDeProdutos>("nome");
  const [verAcabados, setVerAcabados] = useState(false);

  const nomeDaOrdem = ORDENS_DE_PRODUTOS.find((item) => item.id === ordem)!.nome;
  const achados = ordenarProdutos(
    linhas.filter((linha) =>
      combinaComBusca(
        [
          linha.name,
          NOME_DO_TIPO[linha.kind],
          valorParaBusca(linha.preco),
          dataParaBusca(linha.entrou),
          linha.situacao.estado === "acabou" ? "acabou" : null,
          linha.situacao.estado === "semEntrada" ? "sem entrada" : null,
        ],
        busca
      )
    ),
    ordem
  );
  const acabados = achados.filter((linha) => linha.situacao.estado === "acabou");
  const grupos = GRUPOS.map((grupo) => ({
    ...grupo,
    itens: achados.filter(
      (linha) => linha.kind === grupo.id && linha.situacao.estado !== "acabou"
    ),
  })).filter((grupo) => grupo.itens.length > 0);
  // Quem procurou por nome quer ver o que achou, e não um grupo fechado.
  const acabadosAbertos = verAcabados || busca.trim() !== "";

  const renderLinha = (linha: LinhaDeProduto) => {
    const { estado, saiu } = linha.situacao;
    const quando =
      estado === "semEntrada"
        ? "Sem entrada"
        : estado === "acabou"
          ? saiu
            ? `Saiu ${formatDate(saiu)}`
            : "Acabou"
          : linha.entrou
            ? formatDate(linha.entrou)
            : "—";
    const acao =
      estado === "tem"
        ? { nome: "Dar baixa", fazer: onBaixa }
        : estado === "semEntrada"
          ? { nome: "Dar entrada", fazer: onComprar }
          : { nome: "Comprei mais", fazer: onComprar };

    return (
      <article
        key={linha.id}
        className={cn(
          "relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-border/60 px-4 py-2.5 transition-colors last:border-b-0 hover:bg-background/60 @2xl:px-5 @2xl:py-1.5",
          COLUNAS
        )}
      >
        <div className="min-w-0">
          {/* A linha inteira abre o produto; o botão fica por cima dela. */}
          <h3
            className={cn(
              "text-base font-semibold @2xl:text-sm",
              estado === "acabou" ? "text-muted" : "text-foreground"
            )}
          >
            <button
              type="button"
              onClick={() => onAbrir(linha)}
              className="text-left after:absolute after:inset-0 focus:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-accent/40"
            >
              {linha.name}
            </button>
          </h3>
          <p className="mt-0.5 text-sm tabular-nums text-muted @2xl:hidden">
            {linha.preco > 0 ? formatCurrency(linha.preco) : "Sem preço"} ·{" "}
            {estado === "tem" ? `entrou ${quando}` : quando.toLowerCase()}
          </p>
        </div>
        <p className="hidden text-right text-sm tabular-nums text-foreground @2xl:block">
          {linha.preco > 0 ? (
            formatCurrency(linha.preco)
          ) : (
            <span className="text-muted">Sem preço</span>
          )}
        </p>
        <p className="hidden whitespace-nowrap text-right text-sm tabular-nums text-muted @2xl:block">
          {quando}
        </p>
        <button
          type="button"
          onClick={() => acao.fazer(linha)}
          aria-label={`${acao.nome}: ${linha.name}`}
          className="relative z-10 -mr-2 min-h-11 justify-self-end whitespace-nowrap rounded-lg px-2 text-sm font-medium text-primary transition-colors hover:bg-background @2xl:min-h-9"
        >
          {acao.nome}
        </button>
      </article>
    );
  };

  if (linhas.length === 0) {
    return (
      <div className="rounded-[0.875rem] border border-border/65 bg-card shadow-card">
        <p className="px-5 py-6 text-sm text-muted">
          Nenhum produto ainda. Cadastre o primeiro em Novo produto.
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
          placeholder="Nome ou preço"
          rotulo="Buscar produto por nome, tipo, preço ou dia de entrada"
          achados={achados.length}
          total={linhas.length}
          aoLado={
            <button
              type="button"
              onClick={() => setOrdem(proximaOrdem)}
              title="Trocar a ordem da lista"
              aria-label={`Ordem da lista: ${nomeDaOrdem}. Trocar`}
              className="flex h-11 w-[7.25rem] shrink-0 items-center gap-2 rounded-lg border border-border/80 bg-card px-3 text-sm font-medium text-foreground transition-colors hover:border-primary/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:h-10"
            >
              <ArrowsDownUp
                size={16}
                weight="light"
                className="shrink-0 text-muted"
                aria-hidden
              />
              {nomeDaOrdem}
            </button>
          }
        />
      </div>

      {/* A folga embaixo é do botão "+", que cobria a ação da última linha. */}
      <div className="@container overflow-hidden rounded-[0.875rem] border border-border/65 bg-card shadow-card sm:mb-16">
        {achados.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">
            Nada encontrado para “{busca.trim()}”.
          </p>
        ) : (
          <>
            <div
              className={cn(
                "hidden items-center gap-x-4 border-b border-border/70 px-5 py-3 text-xs font-medium text-muted @2xl:grid",
                COLUNAS
              )}
            >
              <span>Produto</span>
              <span className="text-right">Preço</span>
              <span className="text-right">Entrou em</span>
              <span className="sr-only">Ação</span>
            </div>
            {grupos.map((grupo) => (
              <section
                key={grupo.id}
                aria-label={grupo.nome}
                className="border-b border-border/60 last:border-b-0"
              >
                <h2 className="border-b border-border/60 bg-background/70 px-4 py-2 text-sm font-medium text-muted @2xl:px-5">
                  {grupo.nome}
                  <span className="ml-1.5 font-normal">{grupo.itens.length}</span>
                </h2>
                {grupo.itens.map(renderLinha)}
              </section>
            ))}
            {acabados.length > 0 && (
              <section aria-label="Acabaram">
                <h2 className="bg-background/70">
                  <button
                    type="button"
                    onClick={() => setVerAcabados((aberto) => !aberto)}
                    aria-expanded={acabadosAbertos}
                    className="flex min-h-11 w-full items-center gap-1.5 px-4 text-left text-sm font-medium text-muted transition-colors hover:text-foreground @2xl:min-h-9 @2xl:px-5"
                  >
                    Acabaram
                    <span className="font-normal">{acabados.length}</span>
                    <CaretDown
                      size={14}
                      weight="light"
                      className={cn(
                        "transition-transform",
                        acabadosAbertos && "rotate-180"
                      )}
                      aria-hidden
                    />
                  </button>
                </h2>
                {acabadosAbertos && (
                  <div className="border-t border-border/60">
                    {acabados.map(renderLinha)}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
}
