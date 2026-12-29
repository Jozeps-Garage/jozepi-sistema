import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.1.114"],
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
      // No desenvolvimento o arquivo de estilo tem sempre o mesmo nome, e o
      // Safari usava a cópia guardada sem perguntar ao servidor: a tela saía
      // com o visual velho. No site publicado o nome muda a cada versão.
      ...(process.env.NODE_ENV === "development"
        ? [
            {
              source: "/_next/static/:arquivo(.*\\.css)",
              headers: [{ key: "Cache-Control", value: "no-store" }],
            },
          ]
        : []),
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
