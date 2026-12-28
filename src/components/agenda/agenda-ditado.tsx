"use client";

import { useEffect, useRef, useState } from "react";
import { Microphone, PaperPlaneTilt, Sparkle } from "@phosphor-icons/react";
import type { AgendaService, Appointment } from "@/lib/agenda/types";
import {
  casar,
  casarServicos,
  casarVeiculo,
  type DitadoBruto,
} from "@/lib/agenda/ditado";
import { vehicleName } from "@/lib/vehicles/format";
import type { Client } from "@/types/client";

/**
 * Agendar escrevendo ou falando uma frase.
 *
 * Fica onde ficava o "Próximo cliente", que ocupava o topo da Agenda para
 * dizer que não havia nada. O próximo cliente não sumiu: virou a linha de
 * cima, que só aparece quando existe um.
 *
 * O que sai daqui **preenche o formulário de sempre** — não grava nada. É a
 * mesma regra da leitura de nota: a IA sugere, o Jozemar confere na tela que
 * já conhece e salva no botão de sempre.
 */

export interface RascunhoDitado {
  clientId: string;
  vehicleId: string;
  serviceIds: string[];
  date: string;
  startTime: string;
  notes: string;
}

/** O reconhecimento de fala do navegador, que o TypeScript não conhece. */
type Reconhecimento = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};

function criarReconhecimento(): Reconhecimento | null {
  if (typeof window === "undefined") return null;
  const janela = window as unknown as {
    SpeechRecognition?: new () => Reconhecimento;
    webkitSpeechRecognition?: new () => Reconhecimento;
  };
  const Classe = janela.SpeechRecognition ?? janela.webkitSpeechRecognition;
  return Classe ? new Classe() : null;
}

export function AgendaDitado({
  clients,
  services,
  proximo,
  hoje,
  onPreencher,
}: {
  clients: Client[];
  services: AgendaService[];
  proximo: Appointment | null;
  hoje: string;
  onPreencher: (rascunho: RascunhoDitado) => void;
}) {
  const [frase, setFrase] = useState("");
  const [lendo, setLendo] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [naoAchei, setNaoAchei] = useState<string[]>([]);
  const [temMicrofone, setTemMicrofone] = useState(false);
  const reconhecimentoRef = useRef<Reconhecimento | null>(null);

  // Só mostra o microfone onde ele existe: no Firefox, por exemplo, não há.
  useEffect(() => {
    setTemMicrofone(criarReconhecimento() !== null);
    return () => reconhecimentoRef.current?.stop();
  }, []);

  function ouvir() {
    if (ouvindo) {
      reconhecimentoRef.current?.stop();
      return;
    }
    const r = criarReconhecimento();
    if (!r) return;
    reconhecimentoRef.current = r;
    r.lang = "pt-BR";
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => {
      let texto = "";
      for (let i = 0; i < e.results.length; i += 1) {
        texto += e.results[i][0]?.transcript ?? "";
      }
      setFrase(texto.trim());
    };
    r.onerror = () => {
      setOuvindo(false);
      setErro("Não consegui ouvir. Fale de novo ou escreva.");
    };
    r.onend = () => setOuvindo(false);
    setErro(null);
    setOuvindo(true);
    r.start();
  }

  /** Casa o que a frase disse com o cadastro e preenche o formulário. */
  function aplicar(ditado: DitadoBruto) {
    const faltou: string[] = [];

    const cliente = ditado.cliente
      ? casar(
          ditado.cliente,
          clients.map((c) => ({ id: c.id, nome: c.name }))
        )
      : null;
    if (ditado.cliente && !cliente?.achado) faltou.push(`cliente "${ditado.cliente}"`);

    const achadoCliente = cliente?.achado
      ? clients.find((c) => c.id === cliente.achado?.id)
      : undefined;

    const veiculos = (achadoCliente?.vehicles ?? []).map((v) => ({
      id: v.id,
      nome: vehicleName(v),
      placa: v.plate ?? null,
    }));
    const veiculo = casarVeiculo(ditado, veiculos);
    if ((ditado.placa || ditado.veiculo) && !veiculo.achado && achadoCliente) {
      faltou.push(`veículo "${ditado.placa ?? ditado.veiculo}"`);
    }

    const catalogo = services
      .filter((s) => s.active)
      .map((s) => ({ id: s.id, nome: s.name }));
    const casados = casarServicos(ditado.servicos, catalogo);
    casados.forEach((c) => {
      if (!c.achado) faltou.push(`serviço "${c.procurado}"`);
    });

    setNaoAchei(faltou);
    onPreencher({
      clientId: achadoCliente?.id ?? "",
      // Sem veículo dito, o primeiro do cliente é o palpite útil — é o que a
      // tela já faz quando se escolhe um cliente à mão.
      vehicleId: veiculo.achado?.id ?? achadoCliente?.vehicles?.[0]?.id ?? "",
      serviceIds: casados.map((c) => c.achado?.id).filter((id): id is string => Boolean(id)),
      date: ditado.data ?? hoje,
      startTime: ditado.hora ?? "",
      notes: ditado.observacao ?? "",
    });
  }

  async function ler() {
    const texto = frase.trim();
    if (!texto || lendo) return;
    setLendo(true);
    setErro(null);
    setNaoAchei([]);
    try {
      const r = await fetch("/api/agenda/ditado", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ frase: texto }),
      });
      const dados = await r.json();
      if (!r.ok) {
        setErro(dados?.error ?? "Não consegui ler a frase.");
      } else {
        aplicar(dados.ditado as DitadoBruto);
        setFrase("");
      }
    } catch {
      setErro("Não consegui falar com o servidor. Use o formulário.");
    }
    setLendo(false);
  }

  return (
    <div className="rounded-lg border-l-4 border-l-border bg-card p-4 shadow-card sm:p-6">
      {proximo && (
        <p className="mb-3 truncate text-sm text-muted">
          <span className="font-medium text-foreground">Próximo:</span>{" "}
          {proximo.client}
          {proximo.vehicle ? ` · ${proximo.vehicle}` : ""}
          {proximo.startTime ? ` · ${proximo.startTime}` : ""}
        </p>
      )}

      <p className="flex items-center gap-2 text-sm font-medium text-muted">
        <Sparkle size={16} weight="light" aria-hidden />
        Agendar escrevendo ou falando
      </p>

      <div className="mt-3 flex items-end gap-2">
        <textarea
          value={frase}
          onChange={(e) => setFrase(e.target.value)}
          onKeyDown={(e) => {
            // Enter envia; Shift+Enter quebra linha.
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void ler();
            }
          }}
          rows={2}
          placeholder="Ex.: Adriana, Corolla, amanhã 9h, lavagem técnica"
          aria-label="Frase do agendamento"
          className="min-w-0 flex-1 resize-none rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
        />

        {temMicrofone && (
          <button
            type="button"
            onClick={ouvir}
            aria-label={ouvindo ? "Parar de ouvir" : "Falar o agendamento"}
            title={ouvindo ? "Parar de ouvir" : "Falar o agendamento"}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors ${
              ouvindo
                ? "border-danger bg-danger/10 text-danger"
                : "border-border text-muted hover:border-primary/30 hover:text-foreground"
            }`}
          >
            <Microphone size={18} weight={ouvindo ? "fill" : "light"} aria-hidden />
          </button>
        )}

        <button
          type="button"
          onClick={() => void ler()}
          disabled={!frase.trim() || lendo}
          aria-label="Ler a frase e preencher o agendamento"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-white transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          <PaperPlaneTilt size={18} weight="light" aria-hidden />
        </button>
      </div>

      {ouvindo && (
        <p className="mt-2 text-xs text-danger">Ouvindo… pode falar.</p>
      )}
      {lendo && <p className="mt-2 text-xs text-muted">Lendo a frase…</p>}
      {erro && <p className="mt-2 text-xs text-danger">{erro}</p>}
      {naoAchei.length > 0 && (
        // O resto já foi para o formulário; isto é o que ficou sem casar.
        <p className="mt-2 text-xs text-muted">
          Preenchi o que deu. Não achei no cadastro: {naoAchei.join(", ")}.
        </p>
      )}
    </div>
  );
}
