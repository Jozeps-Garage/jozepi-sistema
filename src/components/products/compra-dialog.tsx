"use client";

import { useState } from "react";
import { lerPreco, lerQuantidade } from "@/components/products/campos";
import { Input } from "@/components/ui/input";
import { Janela } from "@/components/ui/janela";
import type { LinhaDeProduto } from "@/lib/products/linhas";
import { diaLocal } from "@/lib/utils/format";
import { formatMoneyInput } from "@/lib/utils/money";

/** Mais unidades de um produto que já existe. */
export function CompraDialog({
  linha,
  onClose,
  onSave,
}: {
  linha: LinhaDeProduto;
  onClose: () => void;
  onSave: (entrada: {
    quantidade: number;
    preco: number;
    dia: string;
  }) => Promise<void>;
}) {
  // A compra que não entrou é antiga: hoje e "1" seriam chute, e é por esses
  // dois números que se conta quanto o produto durou.
  const faltou = linha.situacao.estado === "semEntrada";
  const [quantidade, setQuantidade] = useState(faltou ? "" : "1");
  const [preco, setPreco] = useState(
    linha.preco > 0 ? formatMoneyInput(linha.preco) : ""
  );
  const [dia, setDia] = useState(faltou ? "" : diaLocal());
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar() {
    const unidades = lerQuantidade(quantidade);
    const valor = lerPreco(preco);
    if (unidades === null) return setErro("Informe a quantidade.");
    if (valor === null) return setErro("Informe o preço.");
    if (!dia) return setErro("Informe o dia da compra.");
    if (dia > diaLocal()) return setErro("O dia da compra ainda não chegou.");

    setSalvando(true);
    setErro(null);
    try {
      await onSave({ quantidade: unidades, preco: valor, dia });
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível salvar.");
      setSalvando(false);
    }
  }

  return (
    <Janela
      titulo={faltou ? `Dar entrada em ${linha.name}` : `Comprei mais ${linha.name}`}
      descricao="Só entra no estoque. A conta a pagar é lançada no Financeiro."
      erro={erro}
      salvando={salvando}
      rotuloDeSalvar="Pôr no estoque"
      onClose={onClose}
      onSubmit={() => void salvar()}
    >
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        <Input
          id="compra-quantidade"
          label="Quantidade"
          inputMode="decimal"
          value={quantidade}
          onChange={(event) => setQuantidade(event.target.value)}
        />
        <Input
          id="compra-preco"
          label="Preço de cada"
          prefix="R$"
          inputMode="decimal"
          value={preco}
          onChange={(event) => setPreco(event.target.value)}
        />
        <div className="col-span-2 sm:col-span-1">
          <Input
            id="compra-dia"
            label="Dia da compra"
            type="date"
            max={diaLocal()}
            value={dia}
            onChange={(event) => setDia(event.target.value)}
          />
        </div>
      </div>
    </Janela>
  );
}
