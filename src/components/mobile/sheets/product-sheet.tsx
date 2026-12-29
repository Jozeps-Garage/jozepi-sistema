"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BottomSheet } from "@/components/mobile/bottom-sheet";
import { MoneyField } from "@/components/mobile/sheets/fields";
import {
  TipoDoProduto,
  lerPreco,
  lerQuantidade,
} from "@/components/products/campos";
import { ESTOQUE_MUDOU, cadastrarProduto } from "@/lib/products/cadastro";
import type { StockKind } from "@/lib/products/stock";
import { diaLocal } from "@/lib/utils/format";

interface ProductSheetProps {
  open: boolean;
  onClose: () => void;
  supabase: SupabaseClient;
  workshopId: string;
  onDone: (tone: "success" | "error", message: string) => void;
}

export function ProductSheet({
  open,
  onClose,
  supabase,
  workshopId,
  onDone,
}: ProductSheetProps) {
  const [name, setName] = useState("");
  const [cost, setCost] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [kind, setKind] = useState<StockKind>("liquido");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setName("");
    setCost("");
    setQuantity("1");
    setKind("liquido");
    setError(null);
  }

  function handleClose() {
    if (saving) return;
    reset();
    onClose();
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;

    if (!name.trim()) {
      setError("Informe o nome do produto.");
      return;
    }

    const preco = lerPreco(cost);
    const quantidade = lerQuantidade(quantity);
    if (preco === null) {
      setError("Informe o preço.");
      return;
    }
    if (quantidade === null) {
      setError("Informe a quantidade.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await cadastrarProduto(
        supabase,
        workshopId,
        {
          name: name.trim(),
          kind,
          preco,
          supplierId: null,
          packageVolumeMl: null,
        },
        { quantidade, dia: diaLocal() }
      );
      window.dispatchEvent(new Event(ESTOQUE_MUDOU));
      onDone("success", "Produto cadastrado!");
      reset();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar produto.");
      onDone("error", "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      title="Novo produto"
      description="Entra no estoque com a data de hoje"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Nome"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ex.: Shampoo neutro"
          autoFocus
        />
        <div className="grid grid-cols-2 gap-3">
          <MoneyField
            label={(lerQuantidade(quantity) ?? 1) > 1 ? "Preço de cada" : "Preço"}
            value={cost}
            onChange={setCost}
          />
          <Input
            label="Quantidade"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value.replace(/\D/g, ""))}
            inputMode="numeric"
          />
        </div>
        <TipoDoProduto valor={kind} onChange={setKind} />
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button type="submit" loading={saving} className="w-full">
          Cadastrar produto
        </Button>
      </form>
    </BottomSheet>
  );
}
