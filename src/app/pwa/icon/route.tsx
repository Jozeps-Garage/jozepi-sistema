import { appIcon } from "@/lib/pwa/app-icon";

// Dinâmico: o tamanho/maskable vêm da query string, então não pode ser estático.
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const size = Math.min(1024, Math.max(48, Number(searchParams.get("size")) || 512));
  const maskable = searchParams.get("maskable") === "1";

  return appIcon(size, maskable ? 0.56 : 0.7);
}
