"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Microphone, PaperPlaneTilt, Sparkle } from "@phosphor-icons/react";
import type { AgendaService, Appointment } from "@/lib/agenda/types";
import {
  casar,
  casarServicos,
  casarVeiculo,
  type DitadoBruto,
} from "@/lib/agenda/ditado";
import {
  aplicar as aplicarSugestao,
  completarSozinho,
  sugerir,
  tituloDaLista,
  type Candidato,
  type Sugestao,
} from "@/lib/agenda/sugestoes";
import { formatCurrency } from "@/lib/utils/format";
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
  const campoRef = useRef<HTMLInputElement>(null);
  const fantasmaRef = useRef<HTMLDivElement>(null);
  const [escolhida, setEscolhida] = useState(0);
  const [listaAberta, setListaAberta] = useState(true);

  // O cadastro vira candidatos uma vez só, não a cada tecla.
  const cadastro = useMemo(
    () => ({
      clientes: clients.map(
        (c): Candidato => ({
          id: c.id,
          nome: c.name,
          tipo: "cliente",
          // A segunda linha serve para separar dois clientes de mesmo nome.
          detalhe:
            (c.vehicles ?? []).map((v) => vehicleName(v)).join(", ") ||
            c.phone ||
            "sem carro cadastrado",
        })
      ),
      veiculos: clients.flatMap((c) =>
        (c.vehicles ?? []).map(
          (v): Candidato => ({
            id: v.id,
            nome: vehicleName(v),
            tipo: "veiculo",
            donoId: c.id,
            detalhe: v.plate ?? "sem placa",
          })
        )
      ),
      servicos: services
        .filter((s) => s.active)
        .map(
          (s): Candidato => ({
            id: s.id,
            nome: s.name,
            tipo: "servico",
            detalhe: s.duration_minutes ? `${s.duration_minutes} min` : undefined,
            // O preço à direita é o que decide entre dois polimentos.
            valor: formatCurrency(Number(s.price) || 0),
          })
        ),
    }),
    [clients, services]
  );

  const achadas = useMemo(
    () => (listaAberta ? sugerir(frase, cadastro) : []),
    [frase, cadastro, listaAberta]
  );
  /** Mostra as primeiras e diz quantas existem: é o que avisa quando vale
      escrever mais uma letra em vez de rolar a lista. */
  const sugestoes = achadas.slice(0, 6);
  const fantasma = completarSozinho(frase, sugestoes);

  // A frase passa da largura do campo e ele rola; o cinza atrás tem de rolar
  // junto, senão descola do que está escrito.
  useEffect(() => {
    const campo = campoRef.current;
    const fantasmaEl = fantasmaRef.current;
    if (!campo || !fantasmaEl) return;
    const acompanhar = () => {
      fantasmaEl.scrollLeft = campo.scrollLeft;
    };
    acompanhar();
    campo.addEventListener("scroll", acompanhar);
    return () => campo.removeEventListener("scroll", acompanhar);
  }, [frase, fantasma]);

  function escrever(texto: string) {
    setFrase(texto);
    setListaAberta(true);
    setEscolhida(0);
  }

  /** Põe a sugestão na frase e deixa o dedo pronto para o próximo pedaço. */
  function pegarSugestao(s: Sugestao) {
    const nova = aplicarSugestao(frase, s);
    setFrase(nova);
    setEscolhida(0);
    // O cursor tem de ir para o fim, senão o próximo caractere entra no meio.
    requestAnimationFrame(() => {
      const campo = campoRef.current;
      if (!campo) return;
      campo.focus();
      campo.setSelectionRange(nova.length, nova.length);
    });
  }

  /** Aceita o cinza: completa a palavra sem escolher da lista. */
  function pegarFantasma() {
    if (!fantasma || !sugestoes[0]) return;
    pegarSugestao(sugestoes[0]);
  }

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
        setEscolhida(0);
      }
    } catch {
      setErro("Não consegui falar com o servidor. Use o formulário.");
    }
    setLendo(false);
  }

  return (
    <div className="rounded-[0.875rem] border border-border/65 bg-card p-3 shadow-card sm:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-0.5 text-sm">
        <p className="flex items-center gap-1.5 font-medium text-foreground">
          <Sparkle size={16} weight="light" className="self-center" aria-hidden />
          Agendar escrevendo ou falando
        </p>
        {proximo && (
          <p className="min-w-0 truncate text-muted">
            <span className="font-medium text-foreground">Próximo:</span>{" "}
            {proximo.client}
            {proximo.vehicle ? ` · ${proximo.vehicle}` : ""}
            {proximo.startTime ? ` · ${proximo.startTime}` : ""}
          </p>
        )}
      </div>

      <div className="mt-2 flex items-start gap-2">
        <div className="relative min-w-0 flex-1">
          {/* O cinza vive atrás do campo, com a mesma fonte e o mesmo recuo:
              a parte já digitada fica invisível e só o resto aparece, então
              parece que o campo está se completando sozinho. */}
          <div
            ref={fantasmaRef}
            aria-hidden
            className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre rounded-lg border border-transparent px-3 py-2 text-sm"
          >
            <span className="invisible">{frase}</span>
            <span className="text-muted/50">{fantasma}</span>
          </div>

          <input
            ref={campoRef}
            value={frase}
            onChange={(e) => escrever(e.target.value)}
            onBlur={() => setListaAberta(false)}
            onFocus={() => setListaAberta(true)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" && sugestoes.length > 0) {
                e.preventDefault();
                setEscolhida((i) => (i + 1) % sugestoes.length);
                return;
              }
              if (e.key === "ArrowUp" && sugestoes.length > 0) {
                e.preventDefault();
                setEscolhida((i) => (i - 1 + sugestoes.length) % sugestoes.length);
                return;
              }
              if (e.key === "Tab" && fantasma) {
                e.preventDefault();
                pegarFantasma();
                return;
              }
              if (e.key === "Escape") {
                setListaAberta(false);
                return;
              }
              if (e.key === "Enter") {
                e.preventDefault();
                // Com a lista aberta, Enter escolhe. Fechada, Enter agenda.
                const alvo = sugestoes[escolhida];
                if (alvo) pegarSugestao(alvo);
                else void ler();
              }
            }}
            placeholder="Ex.: Adriana, Corolla, amanhã 9h, lavagem técnica"
            aria-label="Frase do agendamento"
            autoComplete="off"
            className="relative w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />

          {sugestoes.length > 0 && (
            /* O desenho segue o do app que ele usa: cabeçalho dizendo o que
               está sendo oferecido e quantos existem, cada linha com o nome,
               uma segunda linha que desempata e o número à direita — e a
               legenda das teclas no rodapé, que ensina sem precisar de aviso. */
            <div
              // No celular a lista avança por baixo dos botões: na largura só
              // do campo os nomes saíam cortados ("Lavagem Manu…").
              className={`absolute left-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-border bg-card shadow-2xl md:right-0 ${
                temMicrofone ? "-right-24" : "-right-12"
              }`}
            >
              <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-2">
                <span className="text-xs font-medium text-muted">
                  {tituloDaLista(frase)}
                </span>
                <span className="shrink-0 text-xs text-muted">
                  {achadas.length === 1 ? "1 opção" : `${achadas.length} opções`}
                </span>
              </div>

              <ul>
                {sugestoes.map((s, i) => (
                  <li key={`${s.tipo}:${s.id}`}>
                    <button
                      type="button"
                      // onMouseDown, não onClick: o blur do campo fecharia a
                      // lista antes de o clique chegar.
                      onMouseDown={(e) => {
                        e.preventDefault();
                        pegarSugestao(s);
                      }}
                      onMouseEnter={() => setEscolhida(i)}
                      className={`flex w-full items-start justify-between gap-3 px-3 py-2 text-left transition-colors ${
                        i === escolhida ? "bg-primary/5" : ""
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block text-sm font-medium ${
                            i === escolhida ? "text-primary" : "text-foreground"
                          }`}
                        >
                          {s.nome}
                        </span>
                        <span className="block truncate text-xs text-muted">
                          {s.tipo === "cliente"
                            ? "cliente"
                            : s.tipo === "veiculo"
                              ? "carro"
                              : "serviço"}
                          {s.detalhe ? ` · ${s.detalhe}` : ""}
                        </span>
                      </span>
                      {s.valor && (
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                          {s.valor}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>

              <div className="hidden flex-wrap items-center gap-x-3 gap-y-1 border-t border-border px-3 py-2 text-[12px] text-muted md:flex">
                <span>
                  <kbd className="font-sans font-semibold">↑↓</kbd> Navegar
                </span>
                <span>
                  <kbd className="font-sans font-semibold">Enter</kbd> Selecionar
                </span>
                {fantasma && (
                  <span>
                    <kbd className="font-sans font-semibold">Tab</kbd> Completar
                  </span>
                )}
                <span>
                  <kbd className="font-sans font-semibold">Esc</kbd> Fechar
                </span>
              </div>
            </div>
          )}
        </div>

        {temMicrofone && (
          <button
            type="button"
            onClick={ouvir}
            aria-label={ouvindo ? "Parar de ouvir" : "Falar o agendamento"}
            title={ouvindo ? "Parar de ouvir" : "Falar o agendamento"}
            className={`mt-0 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors ${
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
