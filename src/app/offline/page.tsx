import type { Metadata } from "next";
import { JozepsLogo } from "@/components/ui/jozeps-logo";

export const metadata: Metadata = {
  title: "Sem internet — Jozep's Garage",
};

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-8 text-center">
      <JozepsLogo variant="lockup" className="w-48 text-primary" />
      <div className="space-y-2">
        <h1 className="page-title">Sem internet</h1>
        <p className="max-w-xs text-sm leading-relaxed text-muted">
          O sistema precisa de conexão para mostrar os dados da oficina.
        </p>
      </div>
      {/* Link comum, e não o do Next: recarregar é o que confere a conexão. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a
        href="/"
        className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 text-base font-medium text-white shadow-card transition-colors hover:bg-primary-hover sm:text-sm"
      >
        Tentar de novo
      </a>
    </main>
  );
}
