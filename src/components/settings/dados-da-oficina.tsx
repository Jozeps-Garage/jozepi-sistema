"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FalhaAoCarregar } from "@/components/settings/cartao";
import { createClient } from "@/lib/supabase/client";
import { fetchOwnWorkshop } from "@/lib/supabase/current-profile";

type Estado<T> =
  | { fase: "carregando" }
  | { fase: "erro" }
  | { fase: "pronto"; workshopId: string; dados: T };

/**
 * Lê as colunas da oficina e só então mostra o formulário.
 *
 * Cada cartão lia por conta própria e desenhava os campos antes da resposta. Se
 * a leitura falhasse, eles ficavam vazios com o "Salvar" liberado, e salvar
 * assim apagava CNPJ, telefone ou alíquota.
 */
export function DadosDaOficina<T extends object>({
  colunas,
  children,
}: {
  colunas: string;
  children: (dados: T, workshopId: string) => React.ReactNode;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [estado, setEstado] = useState<Estado<T>>({ fase: "carregando" });

  const carregar = useCallback(async () => {
    setEstado({ fase: "carregando" });
    const { workshopId } = await fetchOwnWorkshop(supabase);
    if (!workshopId) {
      setEstado({ fase: "erro" });
      return;
    }

    const { data, error } = await supabase
      .from("workshops")
      .select(colunas)
      .eq("id", workshopId)
      .single();

    if (error || !data) {
      console.error("configurações: falha ao ler a oficina", error);
      setEstado({ fase: "erro" });
      return;
    }
    setEstado({ fase: "pronto", workshopId, dados: data as unknown as T });
  }, [supabase, colunas]);

  useEffect(() => {
    void Promise.resolve().then(carregar);
  }, [carregar]);

  if (estado.fase === "erro") {
    return <FalhaAoCarregar onTentar={() => void carregar()} />;
  }
  if (estado.fase === "carregando") {
    return <p className="text-sm text-muted">Carregando...</p>;
  }
  return children(estado.dados, estado.workshopId);
}

const NAO_SALVOU = "Não consegui salvar. Confira a internet e tente de novo.";

/** Grava na oficina. Sem linha de volta, nada mudou: é erro, não "Salvo". */
export async function salvarOficina(
  supabase: ReturnType<typeof createClient>,
  workshopId: string,
  mudancas: Record<string, unknown>
) {
  const { data, error } = await supabase
    .from("workshops")
    .update(mudancas)
    .eq("id", workshopId)
    .select("id");

  if (error || !data?.length) {
    console.error("configurações: falha ao salvar a oficina", error);
    throw new Error(NAO_SALVOU);
  }
}

/** O vai e vem de todo formulário: salvando, salvo ou o que deu errado. */
export function useSalvar() {
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar(gravar: () => Promise<void>) {
    setSalvando(true);
    setSalvo(false);
    setErro(null);
    try {
      await gravar();
      setSalvo(true);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : NAO_SALVOU);
    } finally {
      setSalvando(false);
    }
  }

  return { salvando, salvo, erro, setErro, salvar };
}
