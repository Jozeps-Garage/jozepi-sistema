"use client";

import { useMemo, useState } from "react";
import { Cartao, RodapeDeSalvar } from "@/components/settings/cartao";
import {
  DadosDaOficina,
  salvarOficina,
  useSalvar,
} from "@/components/settings/dados-da-oficina";
import { Input } from "@/components/ui/input";
import { lerAliquota, lerCodigoNacional } from "@/lib/settings";
import { createClient } from "@/lib/supabase/client";

interface Fiscal {
  nfse_service_code: string | null;
  nfse_iss_rate: number | string | null;
  nfse_service_description: string | null;
}

/**
 * O que vai em toda NFS-e e não muda de nota para nota. A chave da API não está
 * aqui de propósito: ela vive em NOTAAS_API_KEY, no servidor, e nunca passa
 * pelo navegador.
 */
export function ParteNotaFiscal() {
  return (
    <Cartao
      titulo="Nota fiscal de serviço"
      descricao="Vale para toda nota emitida. O contador da oficina informa a alíquota e o código."
    >
      <DadosDaOficina<Fiscal> colunas="nfse_service_code, nfse_iss_rate, nfse_service_description">
        {(fiscal, workshopId) => (
          <Formulario fiscal={fiscal} workshopId={workshopId} />
        )}
      </DadosDaOficina>
    </Cartao>
  );
}

function Formulario({ fiscal, workshopId }: { fiscal: Fiscal; workshopId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [salvos, setSalvos] = useState(() => ({
    aliquota:
      fiscal.nfse_iss_rate === null ? "" : String(fiscal.nfse_iss_rate).replace(".", ","),
    codigo: fiscal.nfse_service_code ?? "",
    descricao: fiscal.nfse_service_description ?? "",
  }));
  const [campos, setCampos] = useState(salvos);
  const { salvando, salvo, erro, setErro, salvar } = useSalvar();

  function mudar(campo: keyof typeof campos, valor: string) {
    setCampos((atual) => ({ ...atual, [campo]: valor }));
    setErro(null);
  }

  function enviar(event: React.FormEvent) {
    event.preventDefault();
    const aliquota = lerAliquota(campos.aliquota);
    if ("erro" in aliquota) {
      setErro(aliquota.erro);
      return;
    }
    const codigo = lerCodigoNacional(campos.codigo);
    if ("erro" in codigo) {
      setErro(codigo.erro);
      return;
    }

    const limpos = {
      aliquota: aliquota.valor === null ? "" : String(aliquota.valor).replace(".", ","),
      codigo: codigo.valor ?? "",
      descricao: campos.descricao.trim(),
    };
    void salvar(async () => {
      await salvarOficina(supabase, workshopId, {
        nfse_iss_rate: aliquota.valor,
        nfse_service_code: codigo.valor,
        nfse_service_description: limpos.descricao || null,
      });
      setCampos(limpos);
      setSalvos(limpos);
    });
  }

  return (
    <form onSubmit={enviar} noValidate>
      {!salvos.aliquota && (
        <p className="mb-4 text-sm text-premium-ink">
          Falta a alíquota do ISS. Sem ela, nenhuma nota é emitida.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          id="nota-aliquota"
          label="Alíquota do ISS (%)"
          placeholder="Ex.: 2,00"
          inputMode="decimal"
          value={campos.aliquota}
          onChange={(event) => mudar("aliquota", event.target.value)}
        />
        <div>
          <Input
            id="nota-codigo"
            label="Código nacional do serviço (opcional)"
            placeholder="Ex.: 140101"
            inputMode="numeric"
            value={campos.codigo}
            onChange={(event) => mudar("codigo", event.target.value)}
          />
          <p className="mt-1.5 text-xs text-muted">
            São 6 números. O da prefeitura e o CNAE são outros. Em branco, vale o
            que estiver cadastrado na Notaas.
          </p>
        </div>
        <div className="sm:col-span-2">
          <Input
            id="nota-descricao"
            label="Descrição padrão do serviço (opcional)"
            placeholder="Serviço de estética automotiva"
            value={campos.descricao}
            onChange={(event) => mudar("descricao", event.target.value)}
          />
        </div>
      </div>
      <RodapeDeSalvar
        mudou={JSON.stringify(campos) !== JSON.stringify(salvos)}
        salvando={salvando}
        salvo={salvo}
        erro={erro}
      />
    </form>
  );
}
