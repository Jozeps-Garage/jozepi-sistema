"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Trash } from "@phosphor-icons/react";
import { Cartao, FalhaAoCarregar } from "@/components/settings/cartao";
import { MensagemJanela } from "@/components/settings/mensagem-janela";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Interruptor } from "@/components/ui/interruptor";
import { createClient } from "@/lib/supabase/client";
import { fetchOwnWorkshop } from "@/lib/supabase/current-profile";
import {
  comExemplos,
  finalidadeVisivel,
  novoRascunho,
  rascunhoDe,
  resumoDoEnvio,
  type DadosDaMensagem,
  type Flow,
  type Rascunho,
} from "@/lib/whatsapp/mensagens";

const COLUNAS = "id, event, name, body, active, offset_minutes, conditions";

function emOrdem(flows: Flow[]) {
  return [...flows].sort(
    (a, b) => a.event.localeCompare(b.event) || a.name.localeCompare(b.name, "pt-BR")
  );
}

export function MensagensAutomaticas({ conectado }: { conectado: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  const [workshopId, setWorkshopId] = useState<string | null>(null);
  /** null: ainda carregando. */
  const [flows, setFlows] = useState<Flow[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aberta, setAberta] = useState<Rascunho | null>(null);
  const [excluindo, setExcluindo] = useState<Flow | null>(null);
  const [apagando, setApagando] = useState(false);

  const carregar = useCallback(async () => {
    setFalhou(false);
    const { workshopId: id } = await fetchOwnWorkshop(supabase);
    const resposta = id
      ? await supabase.from("whatsapp_flows").select(COLUNAS).eq("workshop_id", id)
      : null;
    if (!resposta || resposta.error) {
      console.error("mensagens: falha ao carregar", resposta?.error);
      setFalhou(true);
      return;
    }
    setWorkshopId(id);
    setFlows(emOrdem((resposta.data ?? []) as Flow[]));
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(carregar);
  }, [carregar]);

  /** Devolve o que deu errado, para a janela mostrar ao lado do botão. */
  async function gravar(id: string | null, dados: DadosDaMensagem): Promise<string | null> {
    if (!workshopId) return "Oficina não encontrada. Recarregue a página.";
    const linha = {
      ...dados,
      workshop_id: workshopId,
      updated_at: new Date().toISOString(),
    };
    const tabela = supabase.from("whatsapp_flows");
    const { data, error } = await (id
      ? tabela.update(linha).eq("id", id)
      : tabela.insert(linha)
    )
      .select(COLUNAS)
      .single();

    if (error || !data) {
      console.error("mensagens: falha ao salvar", error);
      // O banco não deixa duas com o mesmo nome no mesmo gatilho.
      return error?.code === "23505"
        ? "Já existe uma mensagem com esse nome para esse momento. Dê outro nome."
        : "Não consegui salvar. Confira a internet e tente de novo.";
    }
    const salva = data as Flow;
    setFlows((atual) =>
      emOrdem([...(atual ?? []).filter((f) => f.id !== salva.id), salva])
    );
    setAberta(null);
    return null;
  }

  async function alternar(flow: Flow) {
    const trocar = (active: boolean) =>
      setFlows((atual) =>
        (atual ?? []).map((f) => (f.id === flow.id ? { ...f, active } : f))
      );
    setErro(null);
    trocar(!flow.active);
    const { data, error } = await supabase
      .from("whatsapp_flows")
      .update({ active: !flow.active, updated_at: new Date().toISOString() })
      .eq("id", flow.id)
      .select("id");
    if (error || !data?.length) {
      console.error("mensagens: falha ao ligar ou desligar", error);
      trocar(flow.active);
      setErro(
        `Não consegui ${flow.active ? "desligar" : "ligar"} "${finalidadeVisivel(flow)}". Ela continua ${flow.active ? "ligada" : "desligada"}.`
      );
    }
  }

  async function excluir() {
    if (!excluindo) return;
    setApagando(true);
    setErro(null);
    const { data, error } = await supabase
      .from("whatsapp_flows")
      .delete()
      .eq("id", excluindo.id)
      .select("id");
    if (error || !data?.length) {
      console.error("mensagens: falha ao excluir", error);
      setErro(`Não consegui excluir "${finalidadeVisivel(excluindo)}".`);
    } else {
      setFlows((atual) => (atual ?? []).filter((f) => f.id !== excluindo.id));
    }
    setApagando(false);
    setExcluindo(null);
  }

  return (
    <Cartao
      titulo="Mensagens automáticas"
      descricao="Só as ligadas são enviadas. Cliente marcado para não receber WhatsApp fica de fora, e nada sai fora do horário da oficina."
      acao={
        flows && (
          <Button
            type="button"
            variant="secondary"
            className="w-full sm:w-auto"
            onClick={() => setAberta(novoRascunho())}
          >
            <Plus size={16} aria-hidden />
            Nova mensagem
          </Button>
        )
      }
    >
      {falhou ? (
        <FalhaAoCarregar onTentar={() => void carregar()} />
      ) : !flows ? (
        <p className="text-sm text-muted">Carregando...</p>
      ) : flows.length === 0 ? (
        <p className="text-sm text-muted">Nenhuma mensagem ainda.</p>
      ) : (
        <ul className="divide-y divide-border/70">
          {flows.map((flow) => {
            const nome = finalidadeVisivel(flow);
            return (
              <li key={flow.id} className="flex items-start gap-2 py-3 first:pt-0 last:pb-0">
                <Interruptor
                  ligado={flow.active}
                  rotulo={`Enviar "${nome}"`}
                  onChange={() => void alternar(flow)}
                />
                <button
                  type="button"
                  onClick={() => setAberta(rascunhoDe(flow))}
                  className="group min-w-0 flex-1 rounded-lg py-1 text-left"
                >
                  <p className="text-sm font-semibold text-foreground group-hover:underline">
                    {nome}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">{resumoDoEnvio(flow)}</p>
                  <p className="mt-1.5 line-clamp-2 text-sm text-muted">
                    {comExemplos(flow.body)}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setExcluindo(flow)}
                  aria-label={`Excluir ${nome}`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                >
                  <Trash size={18} weight="light" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {erro && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {erro}
        </p>
      )}

      {aberta && (
        <MensagemJanela
          inicial={aberta}
          conectado={conectado}
          onClose={() => setAberta(null)}
          onSalvar={(dados) => gravar(aberta.id, dados)}
        />
      )}
      <ConfirmDialog
        open={excluindo !== null}
        title={`Excluir "${excluindo ? finalidadeVisivel(excluindo) : ""}"?`}
        description="Ela deixa de ser enviada e não dá para recuperar. Para só parar por um tempo, desligue. O que já foi enviado não muda."
        confirmLabel="Excluir"
        loading={apagando}
        onConfirm={() => void excluir()}
        onCancel={() => setExcluindo(null)}
      />
    </Cartao>
  );
}
