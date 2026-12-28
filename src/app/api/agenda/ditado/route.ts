import { NextResponse } from "next/server";
import { hasAnthropicKey } from "@/lib/ia/anthropic";
import { lerAgendamento } from "@/lib/ia/agendamento";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_TIME_ZONE,
  dateKeyInTimeZone,
  isMissingTimezoneError,
  resolveTimeZone,
} from "@/lib/timezone";

/** Frase de agendamento é curta. O teto existe para não pagar por texto colado sem querer. */
const MAX_FRASE = 2_000;

/**
 * Lê uma frase e devolve os campos do agendamento.
 *
 * **Não grava nada**, igual à leitura de nota: devolve a sugestão, a tela
 * preenche o formulário e quem salva é o Jozemar, no botão de sempre. É o que
 * dispensa confirmação própria e desfazer — a conferência é a tela que ele já
 * conhece.
 *
 * O casamento com cliente, veículo e serviço acontece no navegador, com as
 * listas que a Agenda já tem em mãos: evita reler o cadastro a cada frase.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  if (!hasAnthropicKey()) {
    return NextResponse.json(
      { error: "O agendamento por frase precisa da ANTHROPIC_API_KEY no servidor." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });
  }

  const { frase } = (body ?? {}) as { frase?: unknown };
  if (typeof frase !== "string" || !frase.trim()) {
    return NextResponse.json({ error: "Escreva ou fale a frase." }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("workshop_id")
    .eq("id", user.id)
    .maybeSingle();

  const workshopId = (profile as { workshop_id?: string } | null)?.workshop_id;
  if (!workshopId) {
    return NextResponse.json({ error: "Oficina não encontrada." }, { status: 400 });
  }

  // "Amanhã" é relativo ao dia da oficina, não ao do servidor.
  let timeZone = DEFAULT_TIME_ZONE;
  const { data: workshop, error: workshopError } = await supabase
    .from("workshops")
    .select("timezone")
    .eq("id", workshopId)
    .maybeSingle();
  if (!workshopError) {
    timeZone = resolveTimeZone((workshop as { timezone?: string | null } | null)?.timezone);
  } else if (!isMissingTimezoneError(workshopError)) {
    timeZone = DEFAULT_TIME_ZONE;
  }

  try {
    const resultado = await lerAgendamento({
      frase: frase.slice(0, MAX_FRASE),
      hoje: dateKeyInTimeZone(new Date(), timeZone),
    });

    if ("erro" in resultado) {
      return NextResponse.json({ error: resultado.erro }, { status: 422 });
    }
    return NextResponse.json({ ditado: resultado.ditado });
  } catch (err) {
    const mensagem = err instanceof Error ? err.message : "";
    // A chave da Anthropic já caiu antes; o aviso precisa dizer o que fazer.
    if (/401|authentication|api[_ ]key/i.test(mensagem)) {
      return NextResponse.json(
        { error: "A chave da Anthropic foi recusada. Confira ANTHROPIC_API_KEY no servidor." },
        { status: 502 }
      );
    }
    return NextResponse.json(
      { error: "Não consegui ler a frase agora. Use o formulário." },
      { status: 502 }
    );
  }
}
