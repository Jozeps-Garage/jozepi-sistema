"use client";

import { useRef, useState } from "react";
import { Camera, Paperclip, Sparkle, WarningCircle, X } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import type { SugestaoDespesa } from "@/lib/agents/nota";

/**
 * Avisa aqui em vez de deixar a Vercel devolver um 413 sem explicação: ela
 * corta o corpo em 4,5 MB, e o base64 engorda o arquivo em um terço.
 */
const MAX_BYTES = 2_900_000;

/**
 * Lê uma nota e preenche o formulário de despesa.
 *
 * Ela não salva nada: devolve os campos e quem confere e aperta Salvar é o
 * Jozemar, na tela que ele já conhece. É isso que dispensa confirmação
 * própria — a conferência é o formulário.
 */
export function LerNotaComIa({
  onFill,
}: {
  onFill: (sugestao: SugestaoDespesa) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [duvidas, setDuvidas] = useState<string[]>([]);
  const inputArquivo = useRef<HTMLInputElement>(null);
  const inputCamera = useRef<HTMLInputElement>(null);

  async function ler() {
    if (lendo) return;
    if (!texto.trim() && !arquivo) {
      setErro("Cole o texto da nota ou escolha o arquivo.");
      return;
    }

    setLendo(true);
    setErro(null);
    setDuvidas([]);

    try {
      const corpo: Record<string, unknown> = {};
      if (texto.trim()) corpo.texto = texto.trim();

      if (arquivo) {
        if (arquivo.size > MAX_BYTES) {
          throw new Error(
            "Arquivo grande demais (o limite é cerca de 2,9 MB). Tire a foto com menos resolução ou mande só as páginas da nota."
          );
        }
        corpo.arquivo = {
          base64: await lerBase64(arquivo),
          mediaType: arquivo.type,
        };
      }

      const resposta = await fetch("/api/despesas/ler-nota", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
      });

      const dados = await resposta.json().catch(() => null);
      if (!resposta.ok) {
        throw new Error(dados?.error ?? "Não consegui ler a nota.");
      }

      const sugestao = dados.sugestao as SugestaoDespesa;
      onFill(sugestao);
      setDuvidas(sugestao.emDuvida ?? []);
      setTexto("");
      setArquivo(null);
      if (inputArquivo.current) inputArquivo.current.value = "";
      if (inputCamera.current) inputCamera.current.value = "";
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não consegui ler a nota.");
    } finally {
      setLendo(false);
    }
  }

  if (!aberto) {
    return (
      <div className="mb-5">
        <button
          type="button"
          onClick={() => setAberto(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-premium/50 bg-premium/5 px-3 py-2 text-xs font-semibold text-premium transition-colors hover:border-premium hover:bg-premium/10"
        >
          <Sparkle size={14} weight="fill" aria-hidden />
          Preencher a partir de uma nota
        </button>
      </div>
    );
  }

  return (
    <div className="mb-5 rounded-lg border border-premium/40 bg-premium/5 p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-foreground">Preencher a partir de uma nota</p>
          <p className="mt-0.5 text-xs text-muted">
            Cole o texto, mande o PDF ou tire uma foto. Os campos vêm preenchidos para
            você conferir — nada é salvo sem você apertar Salvar.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAberto(false)}
          aria-label="Fechar"
          className="shrink-0 rounded-md p-1 text-muted transition-colors hover:bg-background hover:text-foreground"
        >
          <X size={16} aria-hidden />
        </button>
      </div>

      <textarea
        value={texto}
        onChange={(event) => setTexto(event.target.value)}
        rows={3}
        placeholder="Cole aqui o texto da nota, do e-mail ou do WhatsApp do fornecedor — ou use o PDF abaixo..."
        disabled={lendo}
        className="w-full resize-none rounded-md border border-border bg-background px-3 py-2.5 text-base text-foreground placeholder:text-muted focus:border-premium focus:outline-none disabled:opacity-60 sm:text-sm"
      />

      <div className="mt-2 flex flex-wrap items-center gap-2">
        {/*
          Dois campos, e não um: `capture` abre a câmera direto no celular, o que
          impediria escolher um PDF que já está salvo no aparelho.
        */}
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-background">
          <Paperclip size={14} weight="light" aria-hidden />
          PDF ou imagem
          <input
            ref={inputArquivo}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            className="hidden"
            disabled={lendo}
            onChange={(event) => {
              setArquivo(event.target.files?.[0] ?? null);
              setErro(null);
            }}
          />
        </label>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-background">
          <Camera size={14} weight="light" aria-hidden />
          Tirar foto
          <input
            ref={inputCamera}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="hidden"
            disabled={lendo}
            onChange={(event) => {
              setArquivo(event.target.files?.[0] ?? null);
              setErro(null);
            }}
          />
        </label>

        {arquivo && (
          <span className="truncate text-xs text-muted">{arquivo.name}</span>
        )}

        <Button
          type="button"
          onClick={() => void ler()}
          loading={lendo}
          className="ml-auto h-9 min-h-0 px-3 py-0 text-xs"
        >
          Ler nota
        </Button>
      </div>

      {erro && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-danger">
          <WarningCircle size={13} weight="fill" className="mt-0.5 shrink-0" aria-hidden />
          {erro}
        </p>
      )}

      {duvidas.length > 0 && (
        <div className="mt-3 rounded-md border border-warning/40 bg-warning/5 px-3 py-2">
          <p className="text-xs font-bold text-warning">Confira antes de salvar</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-foreground">
            {duvidas.map((duvida) => (
              <li key={duvida}>{duvida}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function lerBase64(arquivo: File) {
  return new Promise<string>((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => {
      const resultado = String(leitor.result ?? "");
      // data:application/pdf;base64,XXXX -> XXXX
      const virgula = resultado.indexOf(",");
      resolve(virgula >= 0 ? resultado.slice(virgula + 1) : resultado);
    };
    leitor.onerror = () => reject(new Error("Não consegui ler o arquivo."));
    leitor.readAsDataURL(arquivo);
  });
}
