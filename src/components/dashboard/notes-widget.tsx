"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Plus, Trash } from "@phosphor-icons/react";
import {
  NOTE_MAX_LENGTH,
  loadOpenNotes,
  type DashboardNote,
} from "@/lib/dashboard/notes";
import { createClient } from "@/lib/supabase/client";

/** A última nota que saiu da lista, para o "Desfazer". */
type Saida = { nota: DashboardNote; motivo: "Feita" | "Apagada" };

function maisNovaPrimeiro(a: DashboardNote, b: DashboardNote) {
  return b.created_at.localeCompare(a.created_at);
}

export function NotesWidget({
  workshopId,
  initialNotes,
}: {
  workshopId: string;
  initialNotes: DashboardNote[] | null;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [notes, setNotes] = useState(initialNotes);
  const [texto, setTexto] = useState("");
  const [ultimaSaida, setUltimaSaida] = useState<Saida | null>(null);
  const [erro, setErro] = useState("");
  // Conta as gravações. Uma leitura que começou antes de uma gravação traz a
  // lista velha, e aplicá-la faria a nota recém-feita reaparecer.
  const gravacoes = useRef(0);

  const recarregar = useCallback(async () => {
    const antes = gravacoes.current;
    const lidas = await loadOpenNotes(supabase, workshopId);
    if (lidas && gravacoes.current === antes) setNotes(lidas);
  }, [supabase, workshopId]);

  // Anotou no celular, olhou no computador: a lista se atualiza ao voltar para
  // a tela, sem precisar recarregar a página.
  useEffect(() => {
    function aoVoltar() {
      if (document.visibilityState === "visible") void recarregar();
    }
    aoVoltar();
    document.addEventListener("visibilitychange", aoVoltar);
    return () => document.removeEventListener("visibilitychange", aoVoltar);
  }, [recarregar]);

  async function adicionar() {
    const body = texto.trim();
    if (!body) return;

    // Limpa já, para dar para escrever a próxima sem esperar a internet.
    setTexto("");
    setErro("");
    gravacoes.current += 1;
    const { data, error } = await supabase
      .from("dashboard_notes")
      .insert({ workshop_id: workshopId, body })
      .select("id, body, created_at")
      .single();
    gravacoes.current += 1;

    if (error || !data) {
      setErro("Não deu para salvar a nota. Tente de novo.");
      setTexto((atual) => atual || body);
      return;
    }
    const nova = data as DashboardNote;
    setNotes((atuais) => [nova, ...(atuais ?? [])].sort(maisNovaPrimeiro));
  }

  // Feita e apagada gravam a mesma coisa: a nota sai da lista e continua no
  // banco. É o que permite desfazer um clique errado na lixeira.
  async function mudar(saida: Saida, sai: boolean) {
    const { nota } = saida;
    const tirar = () =>
      setNotes((atuais) => (atuais ?? []).filter((n) => n.id !== nota.id));
    const devolver = () =>
      setNotes((atuais) =>
        [nota, ...(atuais ?? []).filter((n) => n.id !== nota.id)].sort(
          maisNovaPrimeiro
        )
      );

    setErro("");
    setUltimaSaida(sai ? saida : null);
    if (sai) tirar();
    else devolver();

    gravacoes.current += 1;
    // O `single` acusa quando nenhuma linha mudou; sem ele o banco responde
    // "ok" mesmo sem ter gravado.
    const { error } = await supabase
      .from("dashboard_notes")
      .update({ done_at: sai ? new Date().toISOString() : null })
      .eq("id", nota.id)
      .select("id")
      .single();
    gravacoes.current += 1;

    if (error) {
      setErro("Não deu para salvar. Tente de novo.");
      setUltimaSaida(sai ? null : saida);
      if (sai) devolver();
      else tirar();
    }
  }

  if (!notes) return null;

  return (
    <section className="card-surface h-full" aria-labelledby="notas-titulo">
      <div className="mb-3 flex items-center gap-2">
        <h2 id="notas-titulo" className="section-title">
          Notas
        </h2>
        {notes.length > 0 && (
          <span className="rounded-full bg-background px-2 py-0.5 text-[12px] font-semibold text-muted">
            {notes.length}
          </span>
        )}
      </div>

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void adicionar();
        }}
      >
        <input
          value={texto}
          onChange={(event) => setTexto(event.target.value)}
          maxLength={NOTE_MAX_LENGTH}
          aria-label="Nova nota"
          placeholder="Ex.: comprar cera"
          autoComplete="off"
          enterKeyHint="done"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-input px-4 text-base text-foreground transition-colors duration-300 placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 sm:text-sm"
        />
        <button
          type="submit"
          disabled={!texto.trim()}
          aria-label="Adicionar nota"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary text-white transition-colors duration-300 hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus size={18} aria-hidden />
        </button>
      </form>

      {erro && (
        <p role="alert" className="mt-2 text-xs text-danger">
          {erro}
        </p>
      )}

      {notes.length > 0 && (
        <ul className="mt-2 max-h-72 divide-y divide-border overflow-y-auto">
          {notes.map((nota) => (
            <li key={nota.id} className="group/nota flex items-start">
              <button
                type="button"
                onClick={() => void mudar({ nota, motivo: "Feita" }, true)}
                aria-label={`Marcar como feita: ${nota.body}`}
                className="group -ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full border border-muted/50 text-transparent transition-colors group-hover:border-primary group-hover:text-primary">
                  <Check size={12} weight="bold" aria-hidden />
                </span>
              </button>
              <p className="min-w-0 flex-1 py-3 text-sm leading-5 text-foreground [overflow-wrap:anywhere]">
                {nota.body}
              </p>
              {/* Com mouse, só aparece ao passar por cima. No toque não existe
                  "passar por cima", então fica sempre à vista.
                  Escondida por padrão e mostrada no hover, e não o contrário:
                  com `not-group-hover` ela não sumia mais no Safari. */}
              <button
                type="button"
                onClick={() => void mudar({ nota, motivo: "Apagada" }, true)}
                aria-label={`Apagar: ${nota.body}`}
                title="Apagar nota"
                className="-mr-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted transition-[color,opacity] duration-200 hover:text-danger focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/nota:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100"
              >
                <Trash size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div aria-live="polite">
        {ultimaSaida && (
          <p className="mt-2 flex items-center gap-2 text-xs text-muted">
            <span className="min-w-0 truncate">
              {ultimaSaida.motivo}: {ultimaSaida.nota.body}
            </span>
            <button
              type="button"
              onClick={() => void mudar(ultimaSaida, false)}
              className="min-h-8 shrink-0 font-medium text-premium-ink transition-opacity hover:opacity-70"
            >
              Desfazer
            </button>
          </p>
        )}
      </div>
    </section>
  );
}
