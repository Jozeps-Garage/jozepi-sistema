"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, SignOut } from "@phosphor-icons/react";
import { Cartao, RodapeDeSalvar } from "@/components/settings/cartao";
import { useSalvar } from "@/components/settings/dados-da-oficina";
import { TrocarSenha } from "@/components/settings/trocar-senha";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import {
  deleteProfilePhotoByUrl,
  uploadProfilePhoto,
} from "@/lib/supabase/profile-photo";
import { useSair } from "@/lib/supabase/use-sair";

export interface Perfil {
  userId: string;
  email: string;
  nome: string;
  fotoUrl: string | null;
}

export function PartePerfil({ perfil }: { perfil: Perfil }) {
  const router = useRouter();
  const sair = useSair();
  const fotoRef = useRef<HTMLInputElement>(null);
  const [nome, setNome] = useState(perfil.nome);
  const [nomeSalvo, setNomeSalvo] = useState(perfil.nome);
  const [foto, setFoto] = useState(perfil.fotoUrl);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [erroDaFoto, setErroDaFoto] = useState<string | null>(null);
  const [saindo, setSaindo] = useState(false);
  const { salvando, salvo, erro, setErro, salvar } = useSalvar();

  function salvarNome(event: React.FormEvent) {
    event.preventDefault();
    const limpo = nome.trim();
    if (!limpo) {
      setErro("Informe o seu nome.");
      return;
    }
    void salvar(async () => {
      const { data, error } = await createClient()
        .from("profiles")
        .update({ full_name: limpo })
        .eq("id", perfil.userId)
        .select("id");
      if (error || !data?.length) {
        throw new Error("Não consegui salvar. Confira a internet e tente de novo.");
      }
      setNome(limpo);
      setNomeSalvo(limpo);
      router.refresh();
    });
  }

  async function trocarFoto(arquivo?: File) {
    if (!arquivo) return;
    setEnviandoFoto(true);
    setErroDaFoto(null);
    try {
      const supabase = createClient();
      const anterior = foto;
      const url = await uploadProfilePhoto(supabase, perfil.userId, arquivo);
      const { error } = await supabase.auth.updateUser({ data: { avatar_url: url } });
      if (error) throw error;
      setFoto(url);
      // A foto nova já vale: se a antiga não sair do armazenamento, paciência.
      await deleteProfilePhotoByUrl(supabase, anterior).catch(() => {});
      router.refresh();
    } catch (falha) {
      console.error("perfil: falha ao trocar a foto", falha);
      setErroDaFoto("Não consegui trocar a foto. Tente de novo.");
    } finally {
      setEnviandoFoto(false);
    }
  }

  return (
    <>
      <Cartao titulo="Seus dados">
        <div className="flex items-center gap-4">
          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-background text-xl font-semibold text-foreground">
            {foto ? (
              <Image
                src={foto}
                alt="Sua foto"
                fill
                sizes="64px"
                className="object-cover"
                unoptimized
              />
            ) : (
              (nomeSalvo || perfil.email || "U").slice(0, 1).toUpperCase()
            )}
          </div>
          <div className="min-w-0">
            {/* Um botão só: o celular já pergunta se é foto da galeria ou da
                câmera, e o computador só tem o arquivo mesmo. */}
            <Button
              type="button"
              variant="secondary"
              loading={enviandoFoto}
              onClick={() => fotoRef.current?.click()}
            >
              <Camera size={18} weight="light" aria-hidden />
              Trocar foto
            </Button>
            {erroDaFoto && (
              <p role="alert" className="mt-2 text-sm text-danger">
                {erroDaFoto}
              </p>
            )}
          </div>
          <input
            ref={fotoRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            aria-label="Escolher foto do perfil"
            onChange={(event) => {
              void trocarFoto(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </div>

        <form onSubmit={salvarNome} noValidate className="mt-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="perfil-nome"
              label="Nome"
              value={nome}
              autoComplete="name"
              onChange={(event) => {
                setNome(event.target.value);
                setErro(null);
              }}
            />
            <div className="min-w-0 space-y-1.5">
              <p className="label-caps">E-mail de entrada</p>
              <p className="truncate py-2.5 text-base text-foreground sm:text-sm">
                {perfil.email}
              </p>
            </div>
          </div>
          <RodapeDeSalvar
            mudou={nome.trim() !== nomeSalvo}
            salvando={salvando}
            salvo={salvo}
            erro={erro}
          />
        </form>
      </Cartao>

      <TrocarSenha email={perfil.email} />

      <Cartao
        titulo="Sair da conta"
        descricao="Encerra em todos os aparelhos. Para voltar, use o e-mail e a senha."
        acao={
          <Button
            type="button"
            variant="secondary"
            loading={saindo}
            className="w-full sm:w-auto"
            onClick={() => {
              setSaindo(true);
              void sair().finally(() => setSaindo(false));
            }}
          >
            <SignOut size={18} weight="light" aria-hidden />
            Sair
          </Button>
        }
      />
    </>
  );
}
