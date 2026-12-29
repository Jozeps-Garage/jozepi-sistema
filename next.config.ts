import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.1.114"],
  // O Next adianta o estilo por um cabeçalho `Link: rel=preload`. Com ele, o
  // Safari fica preso na primeira cópia do arquivo, mesmo recarregando e mesmo
  // com `no-store`, e no desenvolvimento o nome nunca muda: a tela saía com o
  // visual velho. Com 1, nada cabe e o cabeçalho não vai (com 0 o React avisa).
  // No site publicado o nome muda quando o conteúdo muda, e o adiantamento fica.
  ...(process.env.NODE_ENV === "development" ? { reactMaxHeadersLength: 1 } : {}),
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
