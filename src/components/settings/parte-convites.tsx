"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Copy } from "@phosphor-icons/react";
import { Cartao, FalhaAoCarregar } from "@/components/settings/cartao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  buildInviteUrl,
  getInviteDisplayStatus,
  type WorkshopInvite,
} from "@/lib/invites";
import { createClient } from "@/lib/supabase/client";
import { fetchOwnWorkshop } from "@/lib/supabase/current-profile";
import { formatDate } from "@/lib/utils/format";

const COLUNAS =
  "id, token, workshop_id, created_by, email, status, expires_at, used_at, used_by, created_at";

function situacao(convite: WorkshopInvite) {
  const status = getInviteDisplayStatus(convite);
  if (status === "usado") {
    return `Usado${convite.used_at ? ` em ${formatDate(convite.used_at)}` : ""}`;
  }
  if (status === "revogado") return "Cancelado";
  return `${status === "expirado" ? "Venceu em" : "Vale até"} ${formatDate(convite.expires_at)}`;
}

export function ParteConvites() {
  const supabase = useMemo(() => createClient(), []);
  const [dono, setDono] = useState<{ userId: string; workshopId: string } | null>(null);
  const [convites, setConvites] = useState<WorkshopInvite[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [email, setEmail] = useState("");
  const [gerando, setGerando] = useState(false);
  const [cancelando, setCancelando] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [verAntigos, setVerAntigos] = useState(false);

  const carregar = useCallback(async () => {
    setFalhou(false);
    const { userId, workshopId } = await fetchOwnWorkshop(supabase);
    const resposta =
      userId && workshopId
        ? await supabase
            .from("invites")
            .select(COLUNAS)
            .eq("workshop_id", workshopId)
            .order("created_at", { ascending: false })
        : null;
    if (!userId || !workshopId || !resposta || resposta.error) {
      console.error("convites: falha ao carregar", resposta?.error);
      setFalhou(true);
      return;
    }
    setDono({ userId, workshopId });
    setConvites((resposta.data as WorkshopInvite[]) ?? []);
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(carregar);
  }, [carregar]);

  async function copiar(convite: WorkshopInvite) {
    try {
      await navigator.clipboard.writeText(buildInviteUrl(convite.token));
      setCopiado(convite.id);
      window.setTimeout(() => setCopiado(null), 2000);
    } catch {
      setErro("Não consegui copiar sozinho. Segure o link para copiar.");
    }
  }

  async function gerar(event: React.FormEvent) {
    event.preventDefault();
    if (!dono) return;
    setErro(null);
    const limpo = email.trim().toLowerCase();
    if (limpo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpo)) {
      setErro("Confira o e-mail, ou deixe em branco.");
      return;
    }

    setGerando(true);
    const { data, error } = await supabase
      .from("invites")
      .insert({
        workshop_id: dono.workshopId,
        created_by: dono.userId,
        email: limpo || null,
      })
      .select(COLUNAS)
      .single();
    setGerando(false);

    if (error || !data) {
      console.error("convites: falha ao gerar", error);
      setErro("Não consegui gerar o convite. Tente de novo.");
      return;
    }
    const convite = data as WorkshopInvite;
    setConvites((atual) => [convite, ...(atual ?? [])]);
    setEmail("");
    await copiar(convite);
  }

  async function cancelar(convite: WorkshopInvite) {
    setErro(null);
    setCancelando(convite.id);
    const { data, error } = await supabase
      .from("invites")
      .update({ status: "revogado" })
      .eq("id", convite.id)
      .eq("status", "pendente")
      .select("id");
    setCancelando(null);
    if (error || !data?.length) {
      console.error("convites: falha ao cancelar", error);
      setErro("Não consegui cancelar. Recarregue a página para ver se ele já foi usado.");
      return;
    }
    setConvites((atual) =>
      (atual ?? []).map((c) => (c.id === convite.id ? { ...c, status: "revogado" } : c))
    );
  }

  const abertos = (convites ?? []).filter((c) => getInviteDisplayStatus(c) === "pendente");
  const antigos = (convites ?? []).filter((c) => getInviteDisplayStatus(c) !== "pendente");

  return (
    <Cartao
      titulo="Convidar alguém"
      descricao="Quem entra pelo link vê e altera tudo da oficina, inclusive o Financeiro. O link vale 7 dias."
    >
      {falhou ? (
        <FalhaAoCarregar onTentar={() => void carregar()} />
      ) : !convites ? (
        <p className="text-sm text-muted">Carregando...</p>
      ) : (
        <>
          <form
            onSubmit={gerar}
            noValidate
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <Input
                id="convite-email"
                label="E-mail da pessoa (em branco, serve para qualquer um)"
                type="email"
                value={email}
                autoComplete="off"
                onChange={(event) => {
                  setEmail(event.target.value);
                  setErro(null);
                }}
              />
            </div>
            <Button type="submit" loading={gerando}>
              Gerar link
            </Button>
          </form>
          {erro && (
            <p role="alert" className="mt-3 text-sm text-danger">
              {erro}
            </p>
          )}

          {abertos.length > 0 && (
            <ul className="mt-5 divide-y divide-border/70 border-t border-border/70">
              {abertos.map((convite) => (
                <li key={convite.id} className="py-3 last:pb-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <div className="min-w-0 flex-1 basis-48">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {convite.email ?? "Para qualquer pessoa"}
                      </p>
                      <p className="text-xs text-muted">{situacao(convite)}</p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void copiar(convite)}
                    >
                      {copiado === convite.id ? (
                        <Check size={16} aria-hidden />
                      ) : (
                        <Copy size={16} weight="light" aria-hidden />
                      )}
                      {copiado === convite.id ? "Copiado" : "Copiar link"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      loading={cancelando === convite.id}
                      onClick={() => void cancelar(convite)}
                    >
                      Cancelar convite
                    </Button>
                  </div>
                  <p className="mt-2 select-all break-all text-xs text-muted">
                    {buildInviteUrl(convite.token)}
                  </p>
                </li>
              ))}
            </ul>
          )}

          {antigos.length > 0 && (
            <div className="mt-4">
              <button
                type="button"
                aria-expanded={verAntigos}
                onClick={() => setVerAntigos((atual) => !atual)}
                className="min-h-11 text-sm font-medium text-primary hover:underline sm:min-h-0"
              >
                {verAntigos
                  ? "Esconder convites antigos"
                  : `Ver convites antigos (${antigos.length})`}
              </button>
              {verAntigos && (
                <ul className="mt-2 divide-y divide-border/70">
                  {antigos.map((convite) => (
                    <li
                      key={convite.id}
                      className="flex flex-wrap justify-between gap-x-4 py-2 text-sm"
                    >
                      <span className="min-w-0 truncate text-foreground">
                        {convite.email ?? "Para qualquer pessoa"}
                      </span>
                      <span className="text-muted">{situacao(convite)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </Cartao>
  );
}
