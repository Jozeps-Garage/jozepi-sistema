import { Button } from "@/components/ui/button";

/** Um assunto dentro de uma parte das Configurações. */
export function Cartao({
  titulo,
  descricao,
  acao,
  children,
}: {
  titulo: string;
  descricao?: string;
  acao?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section className="card-surface">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="text-base font-semibold text-foreground">{titulo}</h3>
          {descricao && <p className="mt-1 text-sm text-muted">{descricao}</p>}
        </div>
        {acao}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </section>
  );
}

/**
 * O fim de todo formulário daqui: o erro ou o "Salvo" ao lado do botão, e o
 * botão apagado enquanto não há nada novo para salvar.
 */
export function RodapeDeSalvar({
  mudou,
  salvando,
  salvo,
  erro,
}: {
  mudou: boolean;
  salvando: boolean;
  salvo: boolean;
  erro: string | null;
}) {
  return (
    <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
      {erro ? (
        <p role="alert" className="text-sm text-danger sm:mr-auto">
          {erro}
        </p>
      ) : (
        salvo &&
        !mudou && (
          <p role="status" className="text-sm text-muted">
            Salvo.
          </p>
        )
      )}
      <Button type="submit" loading={salvando} disabled={!mudou} className="w-full sm:w-auto">
        Salvar
      </Button>
    </div>
  );
}

/** A leitura falhou: avisa e oferece tentar de novo, sem mostrar campo vazio. */
export function FalhaAoCarregar({ onTentar }: { onTentar: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3">
      <p className="text-sm text-danger">
        Não consegui carregar. Confira a internet e tente de novo.
      </p>
      <Button type="button" variant="secondary" onClick={onTentar}>
        Tentar de novo
      </Button>
    </div>
  );
}
