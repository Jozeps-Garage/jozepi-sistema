"use client";

import { useRef, useState } from "react";
import { PaperPlaneTilt } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import { Janela } from "@/components/ui/janela";
import { createClient } from "@/lib/supabase/client";
import { outrasCondicoes } from "@/lib/whatsapp/conditions";
import {
  comExemplos,
  conferir,
  GATILHOS,
  gatilhoDe,
  trocarGatilho,
  UNIDADES,
  VARIAVEIS,
  type DadosDaMensagem,
  type Rascunho,
  type Unidade,
  type WhatsappEvent,
} from "@/lib/whatsapp/mensagens";

export function MensagemJanela({
  inicial,
  conectado,
  onClose,
  onSalvar,
}: {
  inicial: Rascunho;
  conectado: boolean;
  onClose: () => void;
  onSalvar: (dados: DadosDaMensagem) => Promise<string | null>;
}) {
  const textoRef = useRef<HTMLTextAreaElement>(null);
  const [rascunho, setRascunho] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [testando, setTestando] = useState(false);
  const [teste, setTeste] = useState<string | null>(null);

  const gatilho = gatilhoDe(rascunho.event);
  const outrasRegras = outrasCondicoes(rascunho.conditions);

  function mudar(mudancas: Partial<Rascunho>) {
    setRascunho((atual) => ({ ...atual, ...mudancas }));
    setErro(null);
    setTeste(null);
  }

  /** Entra onde está o cursor, e não no fim do texto. */
  function encaixar(chave: string) {
    const campo = textoRef.current;
    const marca = `{{${chave}}}`;
    const inicio = campo?.selectionStart ?? rascunho.body.length;
    const fim = campo?.selectionEnd ?? inicio;
    mudar({
      body: rascunho.body.slice(0, inicio) + marca + rascunho.body.slice(fim),
    });
    requestAnimationFrame(() => {
      campo?.focus();
      campo?.setSelectionRange(inicio + marca.length, inicio + marca.length);
    });
  }

  async function salvar() {
    const conferido = conferir(rascunho);
    if ("erro" in conferido) {
      setErro(conferido.erro);
      return;
    }
    setSalvando(true);
    setErro(await onSalvar(conferido.dados));
    setSalvando(false);
  }

  // Vai para o próprio número conectado, com o texto que está na tela.
  async function testar() {
    setTestando(true);
    setTeste(null);
    const { error } = await createClient().functions.invoke("whatsapp", {
      body: { action: "test", text: comExemplos(rascunho.body) },
    });
    if (error) console.error("mensagens: falha no teste", error);
    const espera = (error as { context?: Response } | null)?.context?.status === 429;
    setTeste(
      !error
        ? "Teste enviado para o número da oficina."
        : espera
          ? "O WhatsApp pede um intervalo entre envios. Tente de novo em instantes."
          : "Não consegui enviar o teste. Tente de novo."
    );
    setTestando(false);
  }

  return (
    <Janela
      titulo={rascunho.id ? "Editar mensagem" : "Nova mensagem"}
      rotuloDeSalvar="Salvar"
      larga
      salvando={salvando}
      erro={erro}
      onClose={onClose}
      onSubmit={() => void salvar()}
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            id="mensagem-nome"
            label="Para que serve"
            value={rascunho.name}
            maxLength={60}
            onChange={(event) => mudar({ name: event.target.value })}
          />
          <div className="min-w-0">
            <Dropdown
              id="mensagem-gatilho"
              label="Quando enviar"
              value={rascunho.event}
              searchable={false}
              options={GATILHOS.map((g) => ({ value: g.event, label: g.titulo }))}
              onChange={(event) => {
                setRascunho((atual) => trocarGatilho(atual, event as WhatsappEvent));
                setErro(null);
                setTeste(null);
              }}
            />
            <p className="mt-1.5 text-xs text-muted">{gatilho.quando}</p>
          </div>

          {gatilho.prazo !== "nenhum" && (
            <div>
              <label htmlFor="mensagem-prazo" className="label-caps">
                {gatilho.prazo === "antes"
                  ? "Quanto tempo antes"
                  : "Quanto tempo depois de finalizar"}
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="mensagem-prazo"
                  inputMode="numeric"
                  value={rascunho.quantidade}
                  onChange={(event) => mudar({ quantidade: event.target.value })}
                  className="w-20 shrink-0 rounded-lg border border-border bg-input px-4 py-3 text-base text-foreground transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 sm:py-2.5 sm:text-sm"
                />
                <Dropdown
                  ariaLabel="Unidade do prazo"
                  className="min-w-0 flex-1"
                  value={rascunho.unidade}
                  options={UNIDADES.map((u) => ({ value: u.chave, label: u.chave }))}
                  onChange={(unidade) => mudar({ unidade: unidade as Unidade })}
                />
              </div>
            </div>
          )}

          <div>
            <Input
              id="mensagem-minimo"
              label="Só ordens acima de (opcional)"
              prefix="R$"
              placeholder="Todas"
              inputMode="decimal"
              value={rascunho.minimo}
              onChange={(event) => mudar({ minimo: event.target.value })}
            />
          </div>
        </div>

        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-foreground">
          <input
            type="checkbox"
            checked={rascunho.active}
            onChange={(event) => mudar({ active: event.target.checked })}
            className="h-5 w-5 accent-primary"
          />
          Ligada: enviar aos clientes automaticamente
        </label>

        {outrasRegras.length > 0 && (
          <p className="text-xs text-muted">
            Esta mensagem tem outras regras gravadas que não aparecem aqui (
            {outrasRegras.join(", ")}). Elas continuam valendo.
          </p>
        )}

        <div>
          <label htmlFor="mensagem-texto" className="label-caps">
            Mensagem
          </label>
          <textarea
            id="mensagem-texto"
            ref={textoRef}
            value={rascunho.body}
            onChange={(event) => mudar({ body: event.target.value })}
            rows={8}
            maxLength={1000}
            className="mt-1.5 w-full rounded-lg border border-border bg-input px-4 py-3 text-base text-foreground transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 sm:text-sm"
          />
          <p className="mt-2 text-xs text-muted">Encaixar onde está o cursor:</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {VARIAVEIS.map((v) => (
              <button
                key={v.chave}
                type="button"
                onClick={() => encaixar(v.chave)}
                className="min-h-10 rounded-lg border border-border bg-card px-3 text-sm text-foreground transition-colors hover:bg-background sm:min-h-8 sm:text-xs"
              >
                {v.rotulo}
              </button>
            ))}
          </div>
        </div>

        {rascunho.body.trim() && (
          <div className="rounded-lg bg-background px-4 py-3">
            <p className="text-xs text-muted">Como o cliente vê, com um exemplo</p>
            <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-foreground">
              {comExemplos(rascunho.body)}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="secondary"
                loading={testando}
                disabled={!conectado}
                onClick={() => void testar()}
              >
                <PaperPlaneTilt size={16} weight="light" aria-hidden />
                Enviar teste para a oficina
              </Button>
              <p role="status" className="text-xs text-muted">
                {conectado ? teste : "Conecte o WhatsApp para poder testar."}
              </p>
            </div>
          </div>
        )}
      </div>
    </Janela>
  );
}
