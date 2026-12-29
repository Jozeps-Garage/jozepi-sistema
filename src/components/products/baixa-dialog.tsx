"use client";

import { useState } from "react";
import { EscolhaUnica, lerQuantidade } from "@/components/products/campos";
import { Input } from "@/components/ui/input";
import { Janela } from "@/components/ui/janela";
import { preverBaixa, type Atendimento } from "@/lib/products/historico";
import type { LinhaDeProduto } from "@/lib/products/linhas";
import { formatDuration } from "@/lib/products/stock";
import { diaLocal, formatCurrency, formatDate } from "@/lib/utils/format";

type Motivo = "Acabou" | "Perdi" | "Quebrou" | "Vendi" | "Outro";

const MOTIVOS: Motivo[] = ["Acabou", "Perdi", "Quebrou", "Outro"];
/** Máquina não acaba. */
const MOTIVOS_DO_PATRIMONIO: Motivo[] = ["Quebrou", "Vendi", "Perdi", "Outro"];

/**
 * O produto saiu: quando e por quê. A resposta que interessa, quanto durou e
 * quanto custou por carro, já aparece antes de confirmar.
 */
export function BaixaDialog({
  linha,
  atendimentos,
  onClose,
  onSave,
}: {
  linha: LinhaDeProduto;
  /** Nulo: não deu para ler os atendimentos, e a conta por carro não aparece. */
  atendimentos: Atendimento[] | null;
  onClose: () => void;
  onSave: (baixa: {
    quantidade: number;
    dia: string;
    motivo: string;
  }) => Promise<void>;
}) {
  const disponivel = linha.situacao.quantidade;
  const [quantidade, setQuantidade] = useState("1");
  const [dia, setDia] = useState(() => diaLocal());
  const motivos = linha.kind === "patrimonio" ? MOTIVOS_DO_PATRIMONIO : MOTIVOS;
  const [motivo, setMotivo] = useState<Motivo>(motivos[0]);
  const [outro, setOutro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const unidades = lerQuantidade(quantidade);
  const cabe = unidades !== null && unidades <= disponivel;
  const previa =
    cabe && dia
      ? preverBaixa(linha, linha.movimentos, atendimentos ?? [], linha.servicos, {
          quantidade: unidades,
          dia,
        })
      : null;

  async function salvar() {
    if (unidades === null) return setErro("Informe quantos saíram.");
    if (!cabe) {
      return setErro(`Você tem ${disponivel}. Não dá para tirar ${unidades}.`);
    }
    if (!dia) return setErro("Informe o dia em que saiu.");
    if (dia > diaLocal()) return setErro("O dia da saída ainda não chegou.");
    if (previa && !previa.entrouAproximado && dia < previa.entrou) {
      return setErro(`Ele entrou em ${formatDate(previa.entrou)}, depois desse dia.`);
    }

    setSalvando(true);
    setErro(null);
    try {
      await onSave({
        quantidade: unidades,
        dia,
        motivo: motivo === "Outro" ? outro.trim() : motivo,
      });
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível dar baixa.");
      setSalvando(false);
    }
  }

  return (
    <Janela
      titulo={`Dar baixa em ${linha.name}`}
      descricao={
        disponivel > 1 ? `Você tem ${String(disponivel).replace(".", ",")}.` : undefined
      }
      erro={erro}
      salvando={salvando}
      rotuloDeSalvar="Dar baixa"
      onClose={onClose}
      onSubmit={() => void salvar()}
    >
      <div className="space-y-3">
        <EscolhaUnica
          rotulo="O que aconteceu"
          valor={motivo}
          opcoes={motivos.map((id) => ({ id, nome: id }))}
          onChange={setMotivo}
        />
        {motivo === "Outro" && (
          <Input
            id="baixa-motivo"
            label="Qual motivo (opcional)"
            value={outro}
            onChange={(event) => setOutro(event.target.value)}
            placeholder="Ex.: emprestei"
          />
        )}
        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
          <Input
            id="baixa-dia"
            label="Saiu em"
            type="date"
            max={diaLocal()}
            value={dia}
            onChange={(event) => setDia(event.target.value)}
          />
          {disponivel > 1 && (
            <Input
              id="baixa-quantidade"
              label="Quantos saíram"
              inputMode="decimal"
              value={quantidade}
              onChange={(event) => setQuantidade(event.target.value)}
            />
          )}
        </div>
        {previa && previa.dias !== null && (
          <p className="rounded-lg bg-background px-3 py-2.5 text-sm tabular-nums text-muted">
            {previa.entrouAproximado ? "Cadastrado" : "Entrou"} em{" "}
            {formatDate(previa.entrou)}, durou {formatDuration(previa.dias)}
            {atendimentos && previa.carros > 0 && (
              <>
                {" "}
                e atendeu {previa.carros} {previa.carros === 1 ? "carro" : "carros"}
              </>
            )}
            .
            {previa.porCarro !== null && (
              <strong className="mt-0.5 block text-base font-semibold text-foreground">
                {formatCurrency(previa.porCarro)} por carro
              </strong>
            )}
          </p>
        )}
      </div>
    </Janela>
  );
}
