"use client";

import { useState } from "react";
import {
  SupplierFormModal,
  type DadosDoFornecedor,
} from "@/components/products/supplier-form-modal";
import { CampoDeBusca } from "@/components/ui/campo-de-busca";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { supplierLabel, type Supplier } from "@/lib/suppliers/fornecedor";
import { combinaComBusca } from "@/lib/utils/busca";
import { cn } from "@/lib/utils/cn";
import { formatPhone } from "@/lib/utils/format";

const COLUNAS =
  "@2xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_8.5rem]";

/** De quem se compra. Tocar na linha abre tudo o que se sabe do fornecedor. */
export function SuppliersTab({
  suppliers,
  comProdutos,
  aberto,
  onAbrir,
  onFechar,
  onSave,
  onDelete,
}: {
  suppliers: Supplier[];
  /** Quem ainda tem produto ligado, e por isso não pode ser excluído. */
  comProdutos: ReadonlySet<string>;
  /** "novo" abre o cadastro em branco. */
  aberto: Supplier | "novo" | null;
  onAbrir: (supplier: Supplier) => void;
  onFechar: () => void;
  onSave: (dados: DadosDoFornecedor) => Promise<void>;
  onDelete: (supplier: Supplier) => Promise<void>;
}) {
  const [busca, setBusca] = useState("");
  const [excluindo, setExcluindo] = useState<Supplier | null>(null);
  const [apagando, setApagando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const achados = suppliers.filter((supplier) =>
    combinaComBusca(
      [
        supplier.name,
        supplier.tradeName,
        supplier.contactName,
        supplier.cityState,
        supplier.document,
        supplier.phone,
        supplier.phone.replace(/\D/g, ""),
      ],
      busca
    )
  );

  function pedirExclusao(supplier: Supplier) {
    if (comProdutos.has(supplier.id)) {
      setErro(
        `“${supplierLabel(supplier)}” tem produtos ligados a ele. Troque o fornecedor desses produtos antes de excluir.`
      );
      onFechar();
      return;
    }
    setErro(null);
    setExcluindo(supplier);
  }

  async function excluir() {
    if (!excluindo) return;
    setApagando(true);
    setErro(null);
    try {
      await onDelete(excluindo);
      onFechar();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível excluir.");
      onFechar();
    }
    setExcluindo(null);
    setApagando(false);
  }

  return (
    <>
      {suppliers.length > 0 && (
        <div className="mb-3">
          <CampoDeBusca
            valor={busca}
            onChange={setBusca}
            placeholder="Nome, contato ou cidade"
            rotulo="Buscar fornecedor por nome, contato, cidade ou CNPJ"
            achados={achados.length}
            total={suppliers.length}
          />
        </div>
      )}
      {erro && (
        <p
          role="alert"
          className="mb-3 rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger"
        >
          {erro}
        </p>
      )}

      <div className="@container overflow-hidden rounded-[0.875rem] border border-border/65 bg-card shadow-card sm:mb-16">
        {achados.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">
            {suppliers.length === 0
              ? "Nenhum fornecedor ainda. Cadastre o primeiro em Novo fornecedor."
              : `Nada encontrado para “${busca.trim()}”.`}
          </p>
        ) : (
          <>
            <div
              className={cn(
                "hidden gap-x-4 border-b border-border/70 px-5 py-3 text-xs font-medium text-muted @2xl:grid",
                COLUNAS
              )}
            >
              <span>Fornecedor</span>
              <span>Contato</span>
              <span>Cidade</span>
              <span className="text-right">Telefone</span>
            </div>
            {achados.map((supplier) => {
              const telefone = supplier.phone ? formatPhone(supplier.phone) : "";
              return (
                <article
                  key={supplier.id}
                  className={cn(
                    "relative grid items-center gap-x-4 border-b border-border/60 px-4 py-3 transition-colors last:border-b-0 hover:bg-background/60 @2xl:px-5 @2xl:py-2.5",
                    COLUNAS
                  )}
                >
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-foreground @2xl:text-sm">
                      <button
                        type="button"
                        onClick={() => onAbrir(supplier)}
                        className="text-left after:absolute after:inset-0 focus:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-accent/40"
                      >
                        {supplierLabel(supplier)}
                      </button>
                    </h3>
                    {(telefone || supplier.contactName) && (
                      <p className="mt-0.5 text-sm tabular-nums text-muted @2xl:hidden">
                        {[supplier.contactName, telefone].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                  <p className="hidden text-sm text-muted @2xl:block">
                    {supplier.contactName || "—"}
                  </p>
                  <p className="hidden text-sm text-muted @2xl:block">
                    {supplier.cityState || "—"}
                  </p>
                  <p className="hidden whitespace-nowrap text-right text-sm tabular-nums text-foreground @2xl:block">
                    {telefone || <span className="text-muted">—</span>}
                  </p>
                </article>
              );
            })}
          </>
        )}
      </div>

      {aberto && (
        <SupplierFormModal
          key={aberto === "novo" ? "novo" : aberto.id}
          supplier={aberto === "novo" ? null : aberto}
          onClose={onFechar}
          onSave={onSave}
          onDelete={() => aberto !== "novo" && pedirExclusao(aberto)}
        />
      )}
      <ConfirmDialog
        open={excluindo !== null}
        title="Excluir fornecedor"
        description={
          excluindo
            ? `“${supplierLabel(excluindo)}” sai da lista. As despesas dele continuam no Financeiro, sem o nome do fornecedor.`
            : ""
        }
        confirmLabel="Excluir fornecedor"
        loading={apagando}
        onCancel={() => {
          if (!apagando) setExcluindo(null);
        }}
        onConfirm={() => void excluir()}
      />
    </>
  );
}
