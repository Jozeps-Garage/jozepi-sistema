import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

/** Roda o `public/sw.js` de verdade, com um navegador de mentira em volta. */
function ligar(rede: (url: string) => Promise<string>) {
  const gavetas = new Map<string, Map<string, string>>([
    ["jozepi-v2", new Map([["/", "Início de outro dia"]])],
  ]);
  const caminho = (pedido: string | { url: string }) =>
    new URL(typeof pedido === "string" ? pedido : pedido.url, "https://app.teste").pathname;
  const ouvintes: Record<string, (evento: unknown) => void> = {};
  const caches = {
    async open(nome: string) {
      if (!gavetas.has(nome)) gavetas.set(nome, new Map());
      const gaveta = gavetas.get(nome)!;
      return {
        async addAll(urls: string[]) {
          for (const url of urls) gaveta.set(url, await rede(url));
        },
        async put(pedido: { url: string }, corpo: string) {
          gaveta.set(caminho(pedido), corpo);
        },
      };
    },
    keys: async () => [...gavetas.keys()],
    delete: async (nome: string) => gavetas.delete(nome),
    async match(pedido: string | { url: string }) {
      for (const gaveta of gavetas.values()) {
        const achado = gaveta.get(caminho(pedido));
        if (achado) return achado;
      }
    },
  };
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    URL,
    caches,
    fetch: (pedido: { url: string }) => rede(caminho(pedido)),
    self: {
      location: { origin: "https://app.teste" },
      addEventListener: (nome: string, fn: (evento: unknown) => void) => {
        ouvintes[nome] = fn;
      },
      skipWaiting: async () => undefined,
      clients: { claim: async () => undefined },
    },
  });

  const disparar = async (nome: string, extra = {}) => {
    let espera: Promise<unknown> | undefined;
    ouvintes[nome]({
      waitUntil: (p: Promise<unknown>) => (espera = p),
      respondWith: (p: Promise<unknown>) => (espera = p),
      ...extra,
    });
    return espera;
  };
  const abrir = (pagina: string) =>
    disparar("fetch", {
      request: { method: "GET", mode: "navigate", url: `https://app.teste${pagina}` },
    });
  return { disparar, abrir, gavetas };
}

test("sem internet aparece o aviso, e nunca uma página guardada", async () => {
  let ligada = true;
  const app = ligar(async (url) => {
    if (!ligada) throw new TypeError("Failed to fetch");
    return `da rede: ${url}`;
  });
  await app.disparar("install");
  await app.disparar("activate");
  assert.deepEqual([...app.gavetas.keys()], ["jozepi-v3"]);

  assert.equal(await app.abrir("/"), "da rede: /");
  ligada = false;
  assert.equal(await app.abrir("/"), "da rede: /offline");
  assert.deepEqual(
    [...app.gavetas.get("jozepi-v3")!.keys()].sort(),
    ["/manifest.webmanifest", "/offline"]
  );
});
