"use client";

import { useEffect, useMemo, useState } from "react";
import { Cartao, RodapeDeSalvar } from "@/components/settings/cartao";
import {
  DadosDaOficina,
  salvarOficina,
  useSalvar,
} from "@/components/settings/dados-da-oficina";
import { Dropdown } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import { lerCapacidade } from "@/lib/settings";
import { createClient } from "@/lib/supabase/client";
import {
  formatZonedDateTime,
  getTimezoneDropdownOptions,
  resolveTimeZone,
} from "@/lib/timezone";

interface Agenda {
  agenda_capacity: number | null;
  timezone: string | null;
}

export function ParteAgenda() {
  return (
    <Cartao titulo="Vagas e horário">
      <DadosDaOficina<Agenda> colunas="agenda_capacity, timezone">
        {(agenda, workshopId) => (
          <Formulario agenda={agenda} workshopId={workshopId} />
        )}
      </DadosDaOficina>
    </Cartao>
  );
}

function Formulario({ agenda, workshopId }: { agenda: Agenda; workshopId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [salvos, setSalvos] = useState(() => ({
    carros: String(agenda.agenda_capacity ?? ""),
    regiao: resolveTimeZone(agenda.timezone),
  }));
  const [carros, setCarros] = useState(salvos.carros);
  const [regiao, setRegiao] = useState(salvos.regiao);
  const [agora, setAgora] = useState(() => new Date());
  const { salvando, salvo, erro, setErro, salvar } = useSalvar();

  useEffect(() => {
    const relogio = window.setInterval(() => setAgora(new Date()), 30_000);
    return () => window.clearInterval(relogio);
  }, []);

  function enviar(event: React.FormEvent) {
    event.preventDefault();
    const capacidade = lerCapacidade(carros);
    if (capacidade === null) {
      setErro("Informe quantos carros cabem ao mesmo tempo, de 1 em diante.");
      return;
    }
    void salvar(async () => {
      await salvarOficina(supabase, workshopId, {
        agenda_capacity: capacidade,
        timezone: regiao,
      });
      setCarros(String(capacidade));
      setSalvos({ carros: String(capacidade), regiao });
    });
  }

  return (
    <form onSubmit={enviar} noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="min-w-0">
          <Input
            id="agenda-carros"
            label="Carros ao mesmo tempo"
            inputMode="numeric"
            value={carros}
            onChange={(event) => {
              setCarros(event.target.value);
              setErro(null);
            }}
          />
          <p className="mt-1.5 text-xs text-muted">
            O horário só aparece como cheio quando todas as vagas estão ocupadas.
          </p>
        </div>
        <div className="min-w-0">
          <Dropdown
            id="agenda-regiao"
            label="Região"
            value={regiao}
            searchable
            searchPlaceholder="Buscar cidade ou estado"
            options={getTimezoneDropdownOptions(regiao)}
            onChange={(valor) => {
              setRegiao(valor);
              setErro(null);
            }}
          />
          <p className="mt-1.5 text-xs text-muted">
            Lá agora: {formatZonedDateTime(agora, regiao)}.
          </p>
        </div>
      </div>

      <RodapeDeSalvar
        mudou={carros.trim() !== salvos.carros || regiao !== salvos.regiao}
        salvando={salvando}
        salvo={salvo}
        erro={erro}
      />
    </form>
  );
}
