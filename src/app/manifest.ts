import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Jozep's Garage",
    short_name: "Jozepi",
    description: "Atalhos rápidos para o atendimento — Jozep's Garage",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f7f6f3",
    theme_color: "#1a2744",
    categories: ["business", "productivity"],
    // Mudou o desenho, muda o `v`: é o endereço novo que avisa o Android de que
    // o ícone instalado envelheceu.
    icons: [
      {
        src: "/pwa/icon?size=192&v=2",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa/icon?size=512&v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa/icon?size=512&maskable=1&v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
