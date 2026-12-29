import { JozepsLogo } from "@/components/ui/jozeps-logo";

/** O que as telas de fora do sistema têm em comum: a marca e um cartão. */
export function Moldura({
  titulo,
  descricao,
  children,
}: {
  titulo: string;
  descricao?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-background lg:flex-row">
      <div className="flex justify-center bg-sidebar px-6 pb-20 pt-[calc(env(safe-area-inset-top)+3rem)] lg:w-[45%] lg:items-center lg:p-12">
        <JozepsLogo className="w-56 text-white lg:w-full lg:max-w-sm" />
      </div>

      {/* No celular o cartão sobe na faixa da marca, e o formulário fica
          perto do topo: centrado na tela, o teclado cobria o botão. */}
      <div className="-mt-10 flex flex-1 justify-center px-4 pb-10 lg:mt-0 lg:items-center lg:px-12 lg:py-12">
        <div className="card-surface h-fit w-full max-w-md">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {titulo}
          </h1>
          {descricao && (
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{descricao}</p>
          )}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </main>
  );
}

export function Aviso({
  tom,
  children,
}: {
  tom: "erro" | "certo";
  children: React.ReactNode;
}) {
  return (
    <p
      role={tom === "erro" ? "alert" : "status"}
      className={
        tom === "erro"
          ? "rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 text-sm leading-relaxed text-danger"
          : "rounded-lg border border-border bg-background px-4 py-3 text-sm leading-relaxed text-foreground"
      }
    >
      {children}
    </p>
  );
}

/** Os caminhos de texto embaixo do botão principal. */
export const LINK_DE_TEXTO =
  "flex min-h-11 w-full items-center justify-center text-sm font-medium text-primary transition-opacity hover:opacity-70";
