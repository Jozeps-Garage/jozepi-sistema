"use client";

import { useState } from "react";
import { timeSlots } from "@/lib/agenda/constants";
import {
  horariosDeSaida,
  moverChegada,
  saidaDepoisDaChegada,
  semVaga,
  vagasOcupadas,
  type Permanencia,
} from "@/lib/agenda/ocupacao";
import {
  addDays,
  dateKey,
  formatShortDate,
  parseLocalDate,
} from "@/lib/agenda/utils";

type Periodo = Omit<Permanencia, "id">;
type Etapa = "chega" | "sai";

interface ChegadaESaidaProps {
  valor: Periodo;
  onChange: (valor: Periodo) => void;
  agendamentos: readonly Permanencia[];
  capacidade: number;
  /** O agendamento em edição, que não disputa vaga consigo mesmo. */
  editandoId?: string | null;
}

/**
 * Quando o carro chega e quando sai, cada um com seu dia e sua hora.
 *
 * No lugar da chave "Serviço de múltiplos dias": se o dia da saída é outro, o
 * serviço é de mais de um dia, e não há nada para ligar antes. A grade de
 * baixo vale para o lado marcado e usa as vagas daquele dia.
 */
export function ChegadaESaida({
  valor,
  onChange,
  agendamentos,
  capacidade,
  editandoId,
}: ChegadaESaidaProps) {
  const [etapa, setEtapa] = useState<Etapa>(
    valor.startTime && !valor.endTime ? "sai" : "chega"
  );

  const diaSeguinte = valor.date
    ? dateKey(addDays(parseLocalDate(valor.date), 1))
    : "";
  const escolhendoSaida = etapa === "sai" && Boolean(valor.startTime);

  /** Saída que deixou de fazer sentido volta a ficar em branco. */
  function aplicar(novo: Periodo) {
    onChange(
      novo.startTime && novo.endTime && !saidaDepoisDaChegada(novo)
        ? { ...novo, endTime: "" }
        : novo
    );
  }

  function escolherHora(hora: string) {
    if (escolhendoSaida) {
      aplicar({ ...valor, endTime: hora });
      return;
    }
    aplicar({ ...valor, startTime: hora });
    setEtapa("sai");
  }

  const horarios = (escolhendoSaida ? horariosDeSaida : timeSlots).map((hora) => {
    if (escolhendoSaida) {
      const tentativa = { ...valor, endTime: hora };
      const cedoDemais = !saidaDepoisDaChegada(tentativa);
      const cheio =
        !cedoDemais && semVaga(agendamentos, tentativa, capacidade, editandoId);
      return {
        hora,
        marcado: valor.endTime === hora,
        bloqueado: cedoDemais || cheio,
        nota: cheio ? "lotado" : "",
      };
    }
    const ocupadas = vagasOcupadas(agendamentos, valor.date, hora, editandoId);
    const cheio = ocupadas >= capacidade;
    return {
      hora,
      marcado: valor.startTime === hora,
      bloqueado: cheio,
      nota: cheio ? "lotado" : ocupadas > 0 ? `${ocupadas}/${capacidade}` : "",
    };
  });
  const nenhumLivre = horarios.every((item) => item.bloqueado);
  const temOcupada = horarios.some((item) => item.nota.includes("/"));

  const lados = [
    { id: "chega" as const, nome: "Chega", data: valor.date, hora: valor.startTime },
    { id: "sai" as const, nome: "Sai", data: valor.endDate, hora: valor.endTime },
  ];

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2">
        {lados.map((lado) => {
          const ativo = (escolhendoSaida ? "sai" : "chega") === lado.id;
          return (
            <div
              key={lado.id}
              className={`min-w-0 rounded-lg border bg-card p-2.5 transition-colors xl:p-2 ${
                ativo ? "border-primary ring-1 ring-primary" : "border-border"
              }`}
            >
              <button
                type="button"
                onClick={() => setEtapa(lado.id)}
                disabled={lado.id === "sai" && !valor.startTime}
                aria-pressed={ativo}
                className="flex min-h-8 w-full items-baseline justify-between gap-2 text-left"
              >
                <span className="text-sm font-medium text-muted">{lado.nome}</span>
                <span
                  className={`text-lg font-semibold tabular-nums ${
                    lado.hora ? "text-foreground" : "text-muted/50"
                  }`}
                >
                  {lado.hora || "--:--"}
                </span>
              </button>
              <input
                type="date"
                aria-label={
                  lado.id === "chega" ? "Dia da chegada" : "Dia da saída"
                }
                value={lado.data}
                min={lado.id === "sai" ? valor.date : undefined}
                onChange={(event) => {
                  const data = event.target.value;
                  if (lado.id === "chega") {
                    aplicar({
                      ...valor,
                      ...moverChegada(valor.date, valor.endDate, data),
                    });
                    return;
                  }
                  aplicar({ ...valor, endDate: data });
                  if (valor.startTime) setEtapa("sai");
                }}
                className="mt-1 w-full min-w-0 rounded-md border border-border bg-input px-2 py-2 text-base text-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 sm:py-1.5 sm:text-sm xl:px-1.5 xl:text-[0.8125rem] xl:[&::-webkit-calendar-picker-indicator]:ml-0"
              />
            </div>
          );
        })}
      </div>

      <div className="flex min-h-8 items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground">
          {escolhendoSaida ? "Que horas sai" : "Que horas chega"}
          {!escolhendoSaida && valor.date && (
            <span className="font-normal text-muted">
              {" "}
              · {formatShortDate(valor.date)}
            </span>
          )}
        </p>
        {escolhendoSaida && valor.date && (
          <div className="flex shrink-0 gap-1">
            {[
              { nome: "Mesmo dia", data: valor.date },
              { nome: "Dia seguinte", data: diaSeguinte },
            ].map((atalho) => (
              <button
                key={atalho.nome}
                type="button"
                onClick={() => aplicar({ ...valor, endDate: atalho.data })}
                aria-pressed={valor.endDate === atalho.data}
                className={`min-h-8 rounded-full px-2.5 text-xs font-medium transition-colors ${
                  valor.endDate === atalho.data
                    ? "bg-primary/10 text-primary"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {atalho.nome}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Todos os horários à vista: a caixa com rolagem própria prendia o dedo
          no celular e escondia a tarde. */}
      <div className="grid grid-cols-5 gap-1.5">
        {horarios.map(({ hora, marcado, bloqueado, nota }) => (
          <button
            key={hora}
            type="button"
            disabled={bloqueado}
            onClick={() => escolherHora(hora)}
            aria-pressed={marcado}
            className={`flex min-h-10 min-w-0 flex-col xl:min-h-9 items-center justify-center rounded-lg border text-sm font-medium leading-tight tabular-nums transition-colors ${
              marcado
                ? "border-primary bg-primary text-white"
                : bloqueado
                  ? "cursor-not-allowed border-transparent bg-muted/10 text-muted/50"
                  : "border-border/70 bg-card text-foreground hover:border-primary/40 hover:text-primary"
            }`}
          >
            {hora}
            {nota && <span className="text-xs font-normal opacity-75">{nota}</span>}
          </button>
        ))}
      </div>

      <p className="text-xs text-muted empty:hidden">
        {nenhumLivre
          ? escolhendoSaida
            ? "Não há vaga para o carro ficar até esse dia."
            : "Esse dia está lotado."
          : escolhendoSaida
            ? valor.endDate === valor.date
              ? "Vai dormir na loja? Troque o dia em Sai."
              : ""
            : temOcupada
              ? `Embaixo da hora, as vagas ocupadas de ${capacidade}.`
              : ""}
      </p>
    </div>
  );
}
