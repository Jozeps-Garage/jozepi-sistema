"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { Storefront } from "@phosphor-icons/react";
import { Cartao, RodapeDeSalvar } from "@/components/settings/cartao";
import {
  DadosDaOficina,
  salvarOficina,
  useSalvar,
} from "@/components/settings/dados-da-oficina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import {
  deleteWorkshopLogoByUrl,
  uploadWorkshopLogo,
  validateLogoFile,
} from "@/lib/supabase/workshop-logo";
import { isCnpjComplete, maskCnpj, maskPhone } from "@/lib/utils/masks";

interface Oficina {
  name: string | null;
  document: string | null;
  phone: string | null;
  address: string | null;
  logo_url: string | null;
}

interface Campos {
  nome: string;
  cnpj: string;
  telefone: string;
  endereco: string;
}

export function ParteOficina() {
  return (
    <Cartao
      titulo="Dados da oficina"
      descricao="Aparecem no topo dos PDFs que você gera em Relatórios."
    >
      <DadosDaOficina<Oficina> colunas="name, document, phone, address, logo_url">
        {(oficina, workshopId) => (
          <Formulario oficina={oficina} workshopId={workshopId} />
        )}
      </DadosDaOficina>
    </Cartao>
  );
}

function Formulario({ oficina, workshopId }: { oficina: Oficina; workshopId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const logoRef = useRef<HTMLInputElement>(null);
  const [salvos, setSalvos] = useState<Campos>(() => ({
    nome: oficina.name ?? "",
    cnpj: maskCnpj(oficina.document ?? ""),
    telefone: oficina.phone ?? "",
    endereco: oficina.address ?? "",
  }));
  const [campos, setCampos] = useState(salvos);
  const [logoSalvo, setLogoSalvo] = useState(oficina.logo_url);
  /** undefined: não mexeu no logo. null: tirou. */
  const [logoNovo, setLogoNovo] = useState<{ arquivo: File; url: string } | null>();
  const { salvando, salvo, erro, setErro, salvar } = useSalvar();

  useEffect(() => {
    return () => {
      if (logoNovo) URL.revokeObjectURL(logoNovo.url);
    };
  }, [logoNovo]);

  const logo = logoNovo === undefined ? logoSalvo : (logoNovo?.url ?? null);
  const mudou =
    logoNovo !== undefined || JSON.stringify(campos) !== JSON.stringify(salvos);

  function mudar(campo: keyof Campos, valor: string) {
    setCampos((atual) => ({ ...atual, [campo]: valor }));
    setErro(null);
  }

  function escolherLogo(arquivo?: File) {
    if (!arquivo) return;
    const problema = validateLogoFile(arquivo);
    setErro(problema);
    if (!problema) setLogoNovo({ arquivo, url: URL.createObjectURL(arquivo) });
  }

  function enviar(event: React.FormEvent) {
    event.preventDefault();
    const limpos: Campos = {
      nome: campos.nome.trim(),
      cnpj: campos.cnpj.trim(),
      telefone: campos.telefone.trim(),
      endereco: campos.endereco.trim(),
    };
    if (!limpos.nome) {
      setErro("Informe o nome da oficina.");
      return;
    }
    if (limpos.cnpj && !isCnpjComplete(limpos.cnpj)) {
      setErro("O CNPJ tem 14 números. Confira ou deixe em branco.");
      return;
    }

    void salvar(async () => {
      const logoUrl = logoNovo
        ? await uploadWorkshopLogo(supabase, workshopId, logoNovo.arquivo)
        : logo;

      await salvarOficina(supabase, workshopId, {
        name: limpos.nome,
        document: limpos.cnpj || null,
        phone: limpos.telefone || null,
        address: limpos.endereco || null,
        logo_url: logoUrl,
      });

      if (logoSalvo && logoSalvo !== logoUrl) {
        await deleteWorkshopLogoByUrl(supabase, logoSalvo).catch(() => {});
      }
      setLogoSalvo(logoUrl);
      setLogoNovo(undefined);
      setCampos(limpos);
      setSalvos(limpos);
    });
  }

  return (
    <form onSubmit={enviar} noValidate>
      <div className="flex items-center gap-4">
        <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-background">
          {logo ? (
            <Image
              src={logo}
              alt="Logo da oficina"
              fill
              sizes="64px"
              className="object-contain p-1.5"
              unoptimized
            />
          ) : (
            <Storefront size={26} weight="light" className="text-muted" aria-hidden />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
          <Button type="button" variant="secondary" onClick={() => logoRef.current?.click()}>
            {logo ? "Trocar logo" : "Enviar logo"}
          </Button>
          {logo && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                // Sem logo salvo não há o que tirar: é só desistir do escolhido.
                setLogoNovo(logoSalvo ? null : undefined);
                setErro(null);
              }}
            >
              Tirar
            </Button>
          )}
        </div>
        <input
          ref={logoRef}
          type="file"
          accept="image/jpeg,image/png,image/svg+xml"
          className="hidden"
          aria-label="Escolher logo da oficina"
          onChange={(event) => {
            escolherLogo(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Input
          id="oficina-nome"
          label="Nome da oficina"
          value={campos.nome}
          onChange={(event) => mudar("nome", event.target.value)}
        />
        <Input
          id="oficina-cnpj"
          label="CNPJ"
          placeholder="00.000.000/0000-00"
          inputMode="numeric"
          value={campos.cnpj}
          onChange={(event) => mudar("cnpj", maskCnpj(event.target.value))}
        />
        <Input
          id="oficina-telefone"
          label="Telefone"
          placeholder="(00) 00000-0000"
          inputMode="tel"
          value={campos.telefone}
          onChange={(event) => mudar("telefone", maskPhone(event.target.value))}
        />
        <Input
          id="oficina-endereco"
          label="Endereço"
          placeholder="Rua, número, bairro, cidade"
          value={campos.endereco}
          onChange={(event) => mudar("endereco", event.target.value)}
        />
      </div>

      <RodapeDeSalvar mudou={mudou} salvando={salvando} salvo={salvo} erro={erro} />
    </form>
  );
}
