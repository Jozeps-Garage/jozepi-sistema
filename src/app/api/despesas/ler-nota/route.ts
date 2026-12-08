import { NextResponse } from "next/server";
import { hasAnthropicKey } from "@/lib/agents/anthropic";
import { lerNota, mapearParaFormulario, type EntradaDaNota } from "@/lib/agents/nota";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_TIME_ZONE,
  dateKeyInTimeZone,
  isMissingTimezoneError,
  resolveTimeZone,
} from "@/lib/timezone";

/** ~5 MB de base64, que é foto de celular de sobra. */
const MAX_BASE64 = 5_000_000;

const TIPOS_DE_IMAGEM = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/**
 * Lê uma nota de fornecedor e devolve os campos da despesa.
 *
 * **Não grava nada.** Devolve a sugestão, a tela preenche o formulário e quem
 * salva é o Jozemar, no mesmo botão de sempre. É o que dispensa confirmação
 * própria, log de auditoria e desfazer: a conferência é a tela que ele já
 * conhece.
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
      { error: "A leitura de nota precisa da ANTHROPIC_API_KEY no servidor." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });
  }

  const { texto, imagem } = (body ?? {}) as {
    texto?: unknown;
    imagem?: { base64?: unknown; mediaType?: unknown };
  };

  const entrada: EntradaDaNota = {};

  if (typeof texto === "string" && texto.trim()) {
    entrada.texto = texto.slice(0, 20_000);
  }

  if (imagem && typeof imagem.base64 === "string") {
    if (imagem.base64.length > MAX_BASE64) {
      return NextResponse.json(
        { error: "Imagem grande demais. Tire a foto de novo com menos resolução." },
        { status: 400 }
      );
    }
    const tipo = typeof imagem.mediaType === "string" ? imagem.mediaType : "";
    if (!TIPOS_DE_IMAGEM.includes(tipo)) {
      return NextResponse.json(
        { error: "Formato de imagem não aceito. Use JPG, PNG ou WebP." },
        { status: 400 }
      );
    }
    entrada.imagem = { base64: imagem.base64, mediaType: tipo };
  }

  if (!entrada.texto && !entrada.imagem) {
    return NextResponse.json(
      { error: "Cole o texto da nota ou envie a foto." },
      { status: 400 }
    );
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

  const [fornecedores, categorias] = await Promise.all([
    supabase
      .from("suppliers")
      .select("id, name, trade_name")
      .eq("workshop_id", workshopId)
      .order("name", { ascending: true }),
    supabase
      .from("financial_categories")
      .select("id, name")
      .eq("workshop_id", workshopId)
      .eq("type", "despesa")
      .eq("active", true)
      .order("name", { ascending: true }),
  ]);

  if (fornecedores.error) {
    return NextResponse.json({ error: fornecedores.error.message }, { status: 500 });
  }

  const hoje = dateKeyInTimeZone(new Date(), timeZone);

  try {
    const resultado = await lerNota({
      entrada,
      fornecedores: (fornecedores.data ?? []) as { id: string; name: string; trade_name?: string | null }[],
      categorias: (categorias.data ?? []) as { id: string; name: string }[],
      hoje,
    });

    if ("erro" in resultado) {
      return NextResponse.json({ error: resultado.erro }, { status: 422 });
    }

    return NextResponse.json({
      sugestao: mapearParaFormulario({
        nota: resultado.nota,
        fornecedores: (fornecedores.data ?? []) as { id: string; name: string; trade_name?: string | null }[],
        categorias: (categorias.data ?? []) as { id: string; name: string }[],
        hoje,
      }),
    });
  } catch (error) {
    const status = (error as { status?: number })?.status;
    if (status === 401) {
      return NextResponse.json(
        { error: "A chave da Anthropic foi recusada. Confira ANTHROPIC_API_KEY no servidor." },
        { status: 502 }
      );
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Falha ao ler a nota." },
      { status: 500 }
    );
  }
}
