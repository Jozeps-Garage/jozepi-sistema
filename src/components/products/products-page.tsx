"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, X } from "@phosphor-icons/react";
import { Header } from "@/components/layout/header";
import { BaixaDialog } from "@/components/products/baixa-dialog";
import { CompraDialog } from "@/components/products/compra-dialog";
import {
  ProductFormModal,
  type EntradaDoProduto,
} from "@/components/products/product-form-modal";
import { ProductList } from "@/components/products/product-list";
import { StockHistoryTab } from "@/components/products/stock-history-tab";
import type { DadosDoFornecedor } from "@/components/products/supplier-form-modal";
import { SuppliersTab } from "@/components/products/suppliers-tab";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  ESTOQUE_MUDOU,
  atualizarProduto,
  cadastrarProduto,
  type DadosDoProduto,
} from "@/lib/products/cadastro";
import type { ProductItem, ServiceProductUsage } from "@/lib/products/catalog";
import {
  preverBaixa,
  type Atendimento,
  type BaixaDoHistorico,
} from "@/lib/products/historico";
import { montarLinhas, type LinhaDeProduto } from "@/lib/products/linhas";
import { formatDuration, type StockMovement } from "@/lib/products/stock";
import {
  corrigirEntrada,
  corrigirQuantidade,
  darBaixa,
  darEntrada,
  desfazerBaixa,
  loadAtendimentos,
  loadMovementsByProduct,
} from "@/lib/products/stock-repo";
import {
  deleteSupabaseProduct,
  loadSupabaseCatalog,
} from "@/lib/products/supabase-catalog";
import { createClient } from "@/lib/supabase/client";
import { fetchOwnWorkshop } from "@/lib/supabase/current-profile";
import { assertMutationRows } from "@/lib/supabase/mutations";
import {
  loadSuppliers,
  mapSupplierRow,
  sortSuppliers,
  supplierLabel,
  type Supplier,
} from "@/lib/suppliers/fornecedor";
import { saveSupplierRow } from "@/lib/suppliers/save";
import { normalizar } from "@/lib/agenda/ditado";
import { cn } from "@/lib/utils/cn";
import { formatCurrency } from "@/lib/utils/format";

type Aba = "produtos" | "historico" | "fornecedores";

const ABAS: { id: Aba; nome: string }[] = [
  { id: "produtos", nome: "Produtos" },
  { id: "historico", nome: "Histórico" },
  { id: "fornecedores", nome: "Fornecedores" },
];

/** O que está aberto por cima da lista. Guarda o id: a linha é relida depois
 *  de cada gravação. */
type Aberto =
  | { tela: "novo" }
  | { tela: "editar" | "baixa" | "compra" | "excluir"; id: string }
  | null;

interface Dados {
  produtos: ProductItem[];
  usos: Record<string, ServiceProductUsage[]>;
  movimentos: Map<string, StockMovement[]>;
}

const SEM_DADOS: Dados = { produtos: [], usos: {}, movimentos: new Map() };

export function ProductsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [aba, setAba] = useState<Aba>("produtos");
  const [workshopId, setWorkshopId] = useState<string | null>(null);
  const [dados, setDados] = useState<Dados>(SEM_DADOS);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [atendimentos, setAtendimentos] = useState<Atendimento[] | null>(null);
  const [nomeDoServico, setNomeDoServico] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aberto, setAberto] = useState<Aberto>(null);
  const [fornecedorAberto, setFornecedorAberto] = useState<Supplier | "novo" | null>(
    null
  );
  const [excluindo, setExcluindo] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const lerEstoque = useCallback(
    async (oficina: string) => {
      const [catalogo, movimentos] = await Promise.all([
        loadSupabaseCatalog(supabase, oficina),
        loadMovementsByProduct(supabase, oficina),
      ]);
      setDados({
        produtos: catalogo.products,
        usos: catalogo.serviceProductUsages,
        movimentos,
      });
    },
    [supabase]
  );

  useEffect(() => {
    let cancelado = false;

    void (async () => {
      const { workshopId: oficina, error: erroDoPerfil } =
        await fetchOwnWorkshop(supabase);
      if (cancelado) return;
      if (!oficina) {
        setError(erroDoPerfil?.message ?? "Oficina não encontrada.");
        setLoading(false);
        return;
      }
      setWorkshopId(oficina);

      const mensagem = (err: unknown) => (err instanceof Error ? err.message : "");
      const [estoque, fornecedores, carros, servicos] = await Promise.allSettled([
        lerEstoque(oficina),
        loadSuppliers(supabase, oficina),
        loadAtendimentos(supabase, oficina),
        supabase.from("services").select("id, name").eq("workshop_id", oficina),
      ]);
      if (cancelado) return;

      if (estoque.status === "rejected") {
        setError(`Não consegui carregar os produtos. ${mensagem(estoque.reason)}`);
      } else if (fornecedores.status === "rejected") {
        setError(
          `Não consegui carregar os fornecedores. ${mensagem(fornecedores.reason)}`
        );
      }
      if (fornecedores.status === "fulfilled") setSuppliers(fornecedores.value);
      // Sem os atendimentos a tela segue: só a conta por carro fica de fora.
      if (carros.status === "fulfilled") setAtendimentos(carros.value);
      if (servicos.status === "fulfilled") {
        setNomeDoServico(
          new Map(
            ((servicos.value.data as { id: string; name: string }[] | null) ?? []).map(
              (servico) => [servico.id, servico.name]
            )
          )
        );
      }
      setLoading(false);
    })();

    return () => {
      cancelado = true;
    };
  }, [supabase, lerEstoque]);

  useEffect(() => {
    if (!workshopId) return;
    const reler = () => void lerEstoque(workshopId).catch(() => undefined);
    window.addEventListener(ESTOQUE_MUDOU, reler);
    return () => window.removeEventListener(ESTOQUE_MUDOU, reler);
  }, [workshopId, lerEstoque]);

  const linhas = useMemo(
    () => montarLinhas(dados.produtos, dados.movimentos, dados.usos),
    [dados]
  );
  const noEstoque = linhas.filter((linha) => linha.situacao.estado !== "acabou");
  const investido = noEstoque.reduce(
    (total, linha) => total + linha.preco * linha.situacao.quantidade,
    0
  );
  const linhaAberta =
    aberto && "id" in aberto
      ? (linhas.find((linha) => linha.id === aberto.id) ?? null)
      : null;
  const fornecedoresComProduto = useMemo(
    () =>
      new Set(
        dados.produtos
          .map((produto) => produto.supplierId)
          .filter((id): id is string => Boolean(id))
      ),
    [dados.produtos]
  );
  const fechar = useCallback(() => setAberto(null), []);

  function oficinaAtual() {
    if (!workshopId) throw new Error("Oficina não encontrada. Recarregue a página.");
    return workshopId;
  }

  async function salvarProduto(novo: DadosDoProduto, entrada: EntradaDoProduto) {
    const oficina = oficinaAtual();
    const repetido = linhas.find(
      (linha) =>
        linha.id !== linhaAberta?.id && normalizar(linha.name) === normalizar(novo.name)
    );
    if (repetido && normalizar(novo.name) !== normalizar(linhaAberta?.name ?? "")) {
      throw new Error(
        `“${repetido.name}” já está cadastrado. Abra ele na lista e use Comprei mais.`
      );
    }

    try {
      if (!linhaAberta) {
        await cadastrarProduto(supabase, oficina, novo, entrada);
      } else {
        const { situacao } = linhaAberta;
        await atualizarProduto(supabase, oficina, linhaAberta.produto, novo);
        if (situacao.estado === "tem") {
          const compra = situacao.ultimaEntrada;
          const mudouDia = entrada.dia !== situacao.entrou;
          // Sem compra registrada, só corrigir o dia cria uma: mexer no preço
          // do cadastro não prova quando ele foi comprado.
          if (mudouDia || (compra && compra.unitCost !== novo.preco)) {
            await corrigirEntrada(
              supabase,
              oficina,
              {
                id: linhaAberta.id,
                quantidade: situacao.quantidade,
                createdAt: linhaAberta.createdAt,
              },
              compra,
              { preco: novo.preco, dia: entrada.dia }
            );
          }
          if (entrada.quantidade !== situacao.quantidade) {
            await corrigirQuantidade(
              supabase,
              oficina,
              linhaAberta.id,
              entrada.quantidade
            );
          }
        }
      }
    } finally {
      // Mesmo com erro no meio: o que já foi gravado precisa aparecer.
      await lerEstoque(oficina);
    }
    fechar();
  }

  async function salvarCompra(
    linha: LinhaDeProduto,
    compra: { quantidade: number; preco: number; dia: string }
  ) {
    const oficina = oficinaAtual();
    await darEntrada(
      supabase,
      oficina,
      { id: linha.id, kind: linha.kind, quantidadeNaTela: linha.situacao.quantidade },
      compra
    );
    await lerEstoque(oficina);
    fechar();
  }

  async function salvarBaixa(
    linha: LinhaDeProduto,
    baixa: { quantidade: number; dia: string; motivo: string }
  ) {
    const oficina = oficinaAtual();
    const conta = preverBaixa(
      linha,
      linha.movimentos,
      atendimentos ?? [],
      linha.servicos,
      baixa
    );
    await darBaixa(
      supabase,
      oficina,
      { id: linha.id, kind: linha.kind, quantidadeNaTela: linha.situacao.quantidade },
      baixa
    );
    await lerEstoque(oficina);
    fechar();
    const resta = linha.situacao.quantidade - baixa.quantidade;
    setAviso(
      [
        resta > 0
          ? `Baixa em “${linha.name}”: ${resta === 1 ? "resta 1" : `restam ${String(resta).replace(".", ",")}`}`
          : `“${linha.name}” foi para o histórico`,
        conta.dias === null ? null : `durou ${formatDuration(conta.dias)}`,
        conta.porCarro === null
          ? null
          : `${formatCurrency(conta.porCarro)} por carro`,
      ]
        .filter(Boolean)
        .join(", ") + "."
    );
  }

  async function desfazer(baixa: BaixaDoHistorico, linha: LinhaDeProduto) {
    const oficina = oficinaAtual();
    const contadoDepois = linha.movimentos.some(
      (movimento) =>
        movimento.kind === "revisao" &&
        movimento.createdAt > baixa.movimento.createdAt
    );
    await desfazerBaixa(supabase, oficina, baixa.movimento, !contadoDepois);
    await lerEstoque(oficina);
  }

  async function excluirProduto(linha: LinhaDeProduto) {
    const oficina = oficinaAtual();
    setExcluindo(true);
    setError(null);
    try {
      // A despesa guarda o nome do produto em texto; só a ligação se desfaz.
      const { error: erroNaDespesa } = await supabase
        .from("financial_transactions")
        .update({ product_id: null })
        .eq("product_id", linha.id);
      if (erroNaDespesa) throw new Error(erroNaDespesa.message);
      // O histórico e os custos dos serviços saem junto, pelo próprio banco.
      await deleteSupabaseProduct(supabase, linha.id);
      await lerEstoque(oficina);
    } catch (err) {
      setError(
        `Não consegui excluir “${linha.name}”. ${err instanceof Error ? err.message : ""}`
      );
    }
    setExcluindo(false);
    fechar();
  }

  async function salvarFornecedor(novo: DadosDoFornecedor) {
    const oficina = oficinaAtual();
    const atual = fornecedorAberto === "novo" ? null : fornecedorAberto;
    const texto = (valor: string) => valor.trim() || null;
    const { data, error: erroAoSalvar } = await saveSupplierRow(
      supabase,
      oficina,
      {
        workshop_id: oficina,
        name: novo.name.trim(),
        trade_name: texto(novo.tradeName),
        address: texto(novo.address),
        zip_code: texto(novo.zipCode),
        contact_name: texto(novo.contactName),
        phone: texto(novo.phone),
        email: texto(novo.email),
        document: texto(novo.document),
        city_state: texto(novo.cityState),
        category: atual?.category ?? "Outros",
        notes: texto(novo.notes),
        updated_at: new Date().toISOString(),
      },
      atual?.id
    );
    if (erroAoSalvar || !data) {
      throw new Error(erroAoSalvar?.message ?? "Não foi possível salvar o fornecedor.");
    }
    const salvo = mapSupplierRow(data as unknown as Record<string, unknown>);
    setSuppliers((lista) =>
      sortSuppliers([...lista.filter((item) => item.id !== salvo.id), salvo])
    );
    setFornecedorAberto(null);
  }

  async function excluirFornecedor(supplier: Supplier) {
    const { data, error: erroAoExcluir } = await supabase
      .from("suppliers")
      .delete()
      .eq("id", supplier.id)
      .select("id");
    assertMutationRows(data, erroAoExcluir, "excluir o fornecedor");
    setSuppliers((lista) => lista.filter((item) => item.id !== supplier.id));
  }

  const servicosLigados = linhaAberta?.servicos.size ?? 0;

  return (
    <>
      <Header
        title="Produtos"
        description={
          loading
            ? "\u00a0" // guarda a linha: a lista logo abaixo já diz que carrega
            : `${noEstoque.length} ${noEstoque.length === 1 ? "produto" : "produtos"}, ${formatCurrency(investido)} em estoque`
        }
        actions={
          aba === "fornecedores" ? (
            <Button variant="primary" onClick={() => setFornecedorAberto("novo")}>
              <Plus size={16} weight="light" aria-hidden />
              Novo fornecedor
            </Button>
          ) : (
            <Button variant="primary" onClick={() => setAberto({ tela: "novo" })}>
              <Plus size={16} weight="light" aria-hidden />
              Novo produto
            </Button>
          )
        }
      />

      <div className="mb-3 flex gap-1 rounded-[0.875rem] border border-border/65 bg-card p-1 shadow-card sm:w-fit">
        {ABAS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setAba(item.id);
              setAviso(null);
            }}
            aria-pressed={aba === item.id}
            className={cn(
              "min-h-10 flex-1 rounded-[0.625rem] px-3 text-sm font-medium transition-colors sm:flex-none sm:px-5",
              aba === item.id
                ? "bg-primary text-white"
                : "text-muted hover:bg-background hover:text-foreground"
            )}
          >
            {item.nome}
          </button>
        ))}
      </div>

      {error && (
        <p
          role="alert"
          className="mb-3 rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger"
        >
          {error}
        </p>
      )}
      {aviso && (
        <div
          role="status"
          className="mb-3 flex items-center gap-3 rounded-lg border border-border/65 bg-card py-1 pl-4 pr-1 text-sm text-foreground shadow-card"
        >
          <p className="min-w-0 flex-1 py-2">
            {aviso}{" "}
            <button
              type="button"
              onClick={() => {
                setAba("historico");
                setAviso(null);
              }}
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              Ver no histórico
            </button>
          </p>
          <button
            type="button"
            onClick={() => setAviso(null)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:text-foreground sm:h-9 sm:w-9"
            aria-label="Fechar aviso"
          >
            <X size={16} weight="light" aria-hidden />
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-[0.875rem] border border-border/65 bg-card shadow-card">
          <p className="px-5 py-6 text-sm text-muted">Carregando...</p>
        </div>
      ) : aba === "produtos" ? (
        <ProductList
          linhas={linhas}
          onAbrir={(linha) => setAberto({ tela: "editar", id: linha.id })}
          onBaixa={(linha) => setAberto({ tela: "baixa", id: linha.id })}
          onComprar={(linha) => setAberto({ tela: "compra", id: linha.id })}
        />
      ) : aba === "historico" ? (
        <StockHistoryTab
          linhas={linhas}
          atendimentos={atendimentos}
          nomeDoServico={nomeDoServico}
          onDesfazer={desfazer}
        />
      ) : (
        <SuppliersTab
          suppliers={suppliers}
          comProdutos={fornecedoresComProduto}
          aberto={fornecedorAberto}
          onAbrir={setFornecedorAberto}
          onFechar={() => setFornecedorAberto(null)}
          onSave={salvarFornecedor}
          onDelete={excluirFornecedor}
        />
      )}

      {(aberto?.tela === "novo" ||
        ((aberto?.tela === "editar" || aberto?.tela === "excluir") && linhaAberta)) && (
        <ProductFormModal
          key={linhaAberta?.id ?? "novo"}
          linha={linhaAberta}
          fornecedores={[
            { value: "", label: "Sem fornecedor" },
            ...suppliers.map((supplier) => ({
              value: supplier.id,
              label: supplierLabel(supplier),
            })),
          ]}
          onClose={fechar}
          onSave={salvarProduto}
          onComprar={() =>
            linhaAberta && setAberto({ tela: "compra", id: linhaAberta.id })
          }
          onDelete={() =>
            linhaAberta && setAberto({ tela: "excluir", id: linhaAberta.id })
          }
        />
      )}
      {aberto?.tela === "baixa" && linhaAberta && (
        <BaixaDialog
          linha={linhaAberta}
          atendimentos={atendimentos}
          onClose={fechar}
          onSave={(baixa) => salvarBaixa(linhaAberta, baixa)}
        />
      )}
      {aberto?.tela === "compra" && linhaAberta && (
        <CompraDialog
          linha={linhaAberta}
          onClose={fechar}
          onSave={(compra) => salvarCompra(linhaAberta, compra)}
        />
      )}
      <ConfirmDialog
        open={aberto?.tela === "excluir" && linhaAberta !== null}
        title="Excluir produto"
        description={
          linhaAberta
            ? [
                `“${linhaAberta.name}” some da lista e do histórico, e não dá para desfazer.`,
                servicosLigados > 0
                  ? `Ele também sai do custo de ${servicosLigados} ${servicosLigados === 1 ? "serviço" : "serviços"}.`
                  : null,
                linhaAberta.situacao.estado === "tem"
                  ? "Se ele só acabou, use Dar baixa: assim fica registrado quanto durou."
                  : null,
              ]
                .filter(Boolean)
                .join(" ")
            : ""
        }
        confirmLabel="Excluir produto"
        loading={excluindo}
        onCancel={() => {
          if (!excluindo && linhaAberta) {
            setAberto({ tela: "editar", id: linhaAberta.id });
          }
        }}
        onConfirm={() => linhaAberta && void excluirProduto(linhaAberta)}
      />
    </>
  );
}
