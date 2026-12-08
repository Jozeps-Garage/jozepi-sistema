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

/**
 * A Vercel corta o corpo da requisição em 4,5 MB e devolve 413 antes de o
 * código rodar. Base64 engorda o arquivo em um terço, então 4 MB de base64
 * (~3 MB de arquivo) deixa folga para o JSON em volta e para o texto colado.
 */
const MAX_BASE64 = 4_000_000;

const TIPOS_ACEITOS = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
];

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

  const { texto, arquivo } = (body ?? {}) as {
    texto?: unknown;
    arquivo?: { base64?: unknown; mediaType?: unknown };
  };

  const entrada: EntradaDaNota = {};

  if (typeof texto === "string" && texto.trim()) {
    entrada.texto = texto.slice(0, 20_000);
  }

  if (arquivo && typeof arquivo.base64 === "string") {
    if (arquivo.base64.length > MAX_BASE64) {
      return NextResponse.json(
        {
          error:
            "Arquivo grande demais (o limite é cerca de 3 MB). Tire a foto com menos resolução ou mande só as páginas da nota.",
        },
        { status: 400 }
      );
    }
    const tipo = typeof arquivo.mediaType === "string" ? arquivo.mediaType : "";
    if (!TIPOS_ACEITOS.includes(tipo)) {
      return NextResponse.json(
        { error: "Formato não aceito. Use PDF, JPG, PNG ou WebP." },
        { status: 400 }
      );
    }
    entrada.arquivo = { base64: arquivo.base64, mediaType: tipo };
  }

  if (!entrada.texto && !entrada.arquivo) {
    return NextResponse.json(
      { error: "Cole o texto da nota ou envie o arquivo." },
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
