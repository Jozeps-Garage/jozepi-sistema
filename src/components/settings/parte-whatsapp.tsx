"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Cartao, FalhaAoCarregar } from "@/components/settings/cartao";
import { MensagensAutomaticas } from "@/components/settings/mensagens-automaticas";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { createClient } from "@/lib/supabase/client";
import { telefoneDoWhatsapp } from "@/lib/utils/masks";

type Conexao = "missing" | "connecting" | "open" | "close";
type Resposta = { state: Conexao; phone?: string | null; qr?: string | null };

// O QR da Evolution expira em torno de 40 segundos: pedimos um novo antes disso.
const QR_REFRESH_MS = 35_000;
const STATUS_POLL_MS = 4_000;

export function ParteWhatsapp() {
  const supabase = useMemo(() => createClient(), []);
  /** null: ainda não se sabe. Antes começava em "Não configurado", e uma queda
   *  de internet oferecia conectar de novo um número que estava conectado. */
  const [estado, setEstado] = useState<Conexao | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [telefone, setTelefone] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setInterval>[]>([]);

  const limparTimers = useCallback(() => {
    timers.current.forEach(clearInterval);
    timers.current = [];
  }, []);

  const chamar = useCallback(
    async (action: "status" | "connect" | "disconnect") => {
      const { data, error } = await supabase.functions.invoke("whatsapp", {
        body: { action },
      });
      if (error) throw error;
      return data as Resposta;
    },
    [supabase]
  );

  const conferir = useCallback(async () => {
    try {
      const data = await chamar("status");
      setFalhou(false);
      setEstado(data.state);
      setTelefone(data.phone ?? null);
      if (data.state === "open") {
        setQr(null);
        limparTimers();
      }
    } catch (falha) {
      console.error("whatsapp: falha ao conferir a conexão", falha);
      setFalhou(true);
      limparTimers();
    }
  }, [chamar, limparTimers]);

  useEffect(() => {
    void Promise.resolve().then(conferir);
    return limparTimers;
  }, [conferir, limparTimers]);

  async function conectar() {
    setOcupado(true);
    setErro(null);
    try {
      const data = await chamar("connect");
      setEstado(data.state);
      setQr(data.qr ?? null);
      if (data.state === "open") {
        setTelefone(data.phone ?? null);
        return;
      }
      limparTimers();
      timers.current.push(setInterval(conferir, STATUS_POLL_MS));
      timers.current.push(
        setInterval(async () => {
          try {
            const novo = await chamar("connect");
            if (novo.state !== "open") setQr(novo.qr ?? null);
          } catch {
            /* a próxima conferência do estado mostra o erro */
          }
        }, QR_REFRESH_MS)
      );
    } catch (falha) {
      console.error("whatsapp: falha ao conectar", falha);
      setErro("Não consegui gerar o código. Tente de novo em instantes.");
    } finally {
      setOcupado(false);
    }
  }

  async function desconectar() {
    setOcupado(true);
    setErro(null);
    try {
      await chamar("disconnect");
      limparTimers();
      setEstado("missing");
      setTelefone(null);
      setQr(null);
    } catch (falha) {
      console.error("whatsapp: falha ao desconectar", falha);
      setErro("Não consegui desconectar. O número continua conectado.");
    } finally {
      setOcupado(false);
      setConfirmando(false);
    }
  }

  const conectado = estado === "open";

  return (
    <>
      <Cartao
        titulo="Número da oficina"
        descricao={
          falhou || estado === null
            ? undefined
            : conectado
              ? `Conectado${telefone ? `: ${telefoneDoWhatsapp(telefone)}` : "."}`
              : "Desconectado. Enquanto estiver assim, nenhuma mensagem é enviada."
        }
        acao={
          falhou || estado === null ? undefined : conectado ? (
            <Button
              type="button"
              variant="secondary"
              className="w-full sm:w-auto"
              onClick={() => setConfirmando(true)}
            >
              Desconectar
            </Button>
          ) : (
            <Button
              type="button"
              className="w-full sm:w-auto"
              loading={ocupado}
              onClick={() => void conectar()}
            >
              {qr ? "Gerar outro código" : "Conectar"}
            </Button>
          )
        }
      >
        {falhou ? (
          <FalhaAoCarregar onTentar={() => void conferir()} />
        ) : estado === null ? (
          <p className="text-sm text-muted">Conferindo a conexão...</p>
        ) : erro || (qr && !conectado) ? (
          <>
            {erro && (
              <p role="alert" className="text-sm text-danger">
                {erro}
              </p>
            )}
            {qr && !conectado && (
              <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                <Image
                  src={qr}
                  alt="Código para conectar o WhatsApp"
                  width={264}
                  height={264}
                  unoptimized
                  className="h-auto w-56 max-w-full rounded-lg border border-border bg-white p-2"
                />
                <ol className="list-decimal space-y-1.5 pl-5 text-sm text-foreground">
                  <li>Abra o WhatsApp no celular da oficina.</li>
                  <li>Entre em Aparelhos conectados.</li>
                  <li>Toque em Conectar um aparelho e aponte para o código.</li>
                </ol>
              </div>
            )}
          </>
        ) : null}
      </Cartao>

      <MensagensAutomaticas conectado={conectado} />

      <ConfirmDialog
        open={confirmando}
        title="Desconectar o WhatsApp?"
        description="As mensagens que ainda não saíram são canceladas, e nenhuma outra é enviada até conectar de novo."
        confirmLabel="Desconectar"
        loading={ocupado}
        onConfirm={() => void desconectar()}
        onCancel={() => setConfirmando(false)}
      />
    </>
  );
}
