/**
 * O que a tela mostra entre o clique no menu e a página pronta.
 *
 * Sem isto, o Next segura a tela antiga até o servidor responder: o clique não
 * muda nada, parece que não pegou, e a reação natural é clicar de novo. Vale
 * para o grupo inteiro — uma rota só precisa da sua própria se quiser um
 * desenho diferente deste.
 *
 * O desenho imita o que quase toda página tem — título, subtítulo e blocos —
 * para a troca não dar um salto quando o conteúdo real chega.
 */
export default function DashboardLoading() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-live="polite">
      <span className="sr-only">Carregando…</span>

      <div className="mb-6 sm:mb-8">
        <div className="h-8 w-48 rounded-lg bg-muted/15" />
        <div className="mt-2 h-4 w-72 max-w-full rounded bg-muted/10" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="rounded-lg border border-border bg-card p-5 shadow-card"
          >
            <div className="h-3 w-24 rounded bg-muted/15" />
            <div className="mt-3 h-7 w-32 rounded-lg bg-muted/10" />
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-lg border border-border bg-card p-5 shadow-card">
        <div className="h-4 w-40 rounded bg-muted/15" />
        <div className="mt-5 space-y-3">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="flex items-center gap-4">
              <div className="h-4 w-full rounded bg-muted/10" />
              <div className="h-4 w-20 shrink-0 rounded bg-muted/10" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
