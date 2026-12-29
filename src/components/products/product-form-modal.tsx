"use client";

import { useState } from "react";
import { CaretDown, ShoppingCart, Trash } from "@phosphor-icons/react";
import {
  TipoDoProduto,
  lerPreco,
  lerQuantidade,
} from "@/components/products/campos";
import { Dropdown } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import { Janela } from "@/components/ui/janela";
import type { DadosDoProduto } from "@/lib/products/cadastro";
import type { LinhaDeProduto } from "@/lib/products/linhas";
import type { StockKind } from "@/lib/products/stock";
import { cn } from "@/lib/utils/cn";
import { diaLocal, formatCurrency } from "@/lib/utils/format";
import { formatMoneyInput } from "@/lib/utils/money";

const ICON_WEIGHT = "light" as const;

export interface EntradaDoProduto {
  quantidade: number;
  dia: string;
}

/**
 * Nome, preço, dia e quantidade. O resto só serve para o custo dos serviços e
 * para saber de quem comprar, e fica recolhido.
 */
export function ProductFormModal({
  linha,
  fornecedores,
  onClose,
  onSave,
  onComprar,
  onDelete,
}: {
  linha: LinhaDeProduto | null;
  fornecedores: { value: string; label: string }[];
  onClose: () => void;
  onSave: (dados: DadosDoProduto, entrada: EntradaDoProduto) => Promise<void>;
  onComprar: () => void;
  onDelete: () => void;
}) {
  // Quem acabou ou nunca entrou não tem quantidade para corrigir: para esses
  // existe "Comprei mais", que registra o dia e o preço.
  const temEstoque = !linha || linha.situacao.estado === "tem";
  const volumeSalvo = linha?.produto.packageVolumeMl;
  const [name, setName] = useState(linha?.name ?? "");
  const [preco, setPreco] = useState(
    linha && linha.preco > 0 ? formatMoneyInput(linha.preco) : ""
  );
  const [dia, setDia] = useState(linha ? (linha.entrou ?? "") : diaLocal());
  const [quantidade, setQuantidade] = useState(
    linha ? String(linha.situacao.quantidade).replace(".", ",") : "1"
  );
  const [kind, setKind] = useState<StockKind>(linha?.kind ?? "liquido");
  const [supplierId, setSupplierId] = useState(linha?.produto.supplierId ?? "");
  const [volume, setVolume] = useState(
    volumeSalvo ? String(volumeSalvo).replace(".", ",") : ""
  );
  const [detalhes, setDetalhes] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const valor = lerPreco(preco);
  const unidades = lerQuantidade(quantidade);

  async function salvar() {
    if (!name.trim()) return setErro("Informe o nome do produto.");
    if (valor === null) return setErro("Informe o preço.");
    if (temEstoque && !dia) return setErro("Informe o dia em que ele entrou.");
    if (dia > diaLocal()) return setErro("O dia de entrada ainda não chegou.");
    if (temEstoque && unidades === null) {
      return setErro(
        linha
          ? "Para tirar do estoque, feche e use Dar baixa."
          : "Informe quantos você tem."
      );
    }
    const ml = volume.trim()
      ? Number(volume.replace(/\./g, "").replace(",", "."))
      : null;
    if (kind === "liquido" && ml !== null && !(ml > 0)) {
      setDetalhes(true);
      return setErro("Informe o tamanho em ml, ou deixe em branco.");
    }

    setSalvando(true);
    setErro(null);
    try {
      await onSave(
        {
          name: name.trim(),
          kind,
          preco: valor,
          supplierId: supplierId || null,
          packageVolumeMl: kind === "liquido" ? ml : null,
        },
        { quantidade: unidades ?? 0, dia }
      );
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível salvar.");
      setSalvando(false);
    }
  }

  return (
    <Janela
      titulo={linha ? "Editar produto" : "Novo produto"}
      erro={erro}
      salvando={salvando}
      rotuloDeSalvar={linha ? "Salvar" : "Cadastrar"}
      onClose={onClose}
      onSubmit={() => void salvar()}
    >
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-3">
          <Input
            id="produto-nome"
            label="Nome"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ex.: Shampoo neutro"
          />
        </div>
        <Input
          id="produto-preco"
          label={unidades !== null && unidades > 1 ? "Preço de cada" : "Preço"}
          prefix="R$"
          inputMode="decimal"
          value={preco}
          onChange={(event) => setPreco(event.target.value)}
          onBlur={() => valor !== null && setPreco(formatMoneyInput(valor))}
          placeholder="80,00"
        />
        {temEstoque && (
          <>
            <Input
              id="produto-quantidade"
              label="Quantidade"
              inputMode="decimal"
              value={quantidade}
              onChange={(event) => setQuantidade(event.target.value)}
            />
            <div className="col-span-2 sm:col-span-1">
              <Input
                id="produto-entrada"
                label="Entrou em"
                type="date"
                max={diaLocal()}
                value={dia}
                onChange={(event) => setDia(event.target.value)}
              />
            </div>
            {valor !== null && unidades !== null && unidades > 1 && (
              <p className="col-span-2 text-sm text-muted sm:col-span-3">
                {String(unidades).replace(".", ",")} × {formatCurrency(valor)} ={" "}
                {formatCurrency(valor * unidades)}
              </p>
            )}
          </>
        )}
        <div className="col-span-2 sm:col-span-3">
          <TipoDoProduto valor={kind} onChange={setKind} />
        </div>
      </div>

      <button
        type="button"
        onClick={() => setDetalhes((aberto) => !aberto)}
        aria-expanded={detalhes}
        className="-ml-2 mt-2 flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted transition-colors hover:text-foreground sm:min-h-9"
      >
        <CaretDown
          size={14}
          weight={ICON_WEIGHT}
          className={cn("transition-transform", detalhes && "rotate-180")}
          aria-hidden
        />
        {kind === "liquido" ? "Fornecedor e tamanho" : "Fornecedor"}
      </button>
      {detalhes && (
        <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-3">
          <Dropdown
            id="produto-fornecedor"
            label="Fornecedor"
            className={kind === "liquido" ? undefined : "col-span-2"}
            value={supplierId}
            options={fornecedores}
            onChange={setSupplierId}
          />
          {kind === "liquido" && (
            <>
              <Input
                id="produto-volume"
                label="Tamanho (ml)"
                inputMode="decimal"
                value={volume}
                onChange={(event) => setVolume(event.target.value)}
                placeholder="500"
              />
              <p className="col-span-2 text-xs text-muted">
                O tamanho só é usado para calcular o custo por ml em Serviços.
              </p>
            </>
          )}
        </div>
      )}

      {linha && (
        <div className="mt-3 flex flex-wrap justify-center gap-x-4 border-t border-border/70 pt-2">
          <button
            type="button"
            onClick={onComprar}
            className="flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted transition-colors hover:text-foreground sm:min-h-10"
          >
            <ShoppingCart size={14} weight={ICON_WEIGHT} aria-hidden />
            {linha.situacao.estado === "semEntrada" ? "Dar entrada" : "Comprei mais"}
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted transition-colors hover:text-danger sm:min-h-10"
          >
            <Trash size={14} weight={ICON_WEIGHT} aria-hidden />
            Excluir produto
          </button>
        </div>
      )}
    </Janela>
  );
}
