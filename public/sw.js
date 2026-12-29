// Service worker leve para o PWA da Jozep's Garage.
// Objetivo: tornar o app instalável e dar um fallback offline decente.
// NÃO cacheia chamadas ao Supabase, respostas de API nem páginas — só a tela de
// "sem internet" e os estáticos.

const CACHE_VERSION = "jozepi-v3";
const APP_SHELL = ["/offline", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isCacheableStatic(url) {
  return (
    url.origin === self.location.origin &&
    /\.(?:css|js|woff2?|png|jpg|jpeg|gif|svg|webp|ico)$/i.test(url.pathname)
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Só lida com GET do mesmo domínio. Deixa Supabase/POST/etc. passarem direto.
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navegações (páginas): sempre da rede. A cópia guardada mostrava o Início de
  // outro dia como se fosse o de agora, e ficava no aparelho depois de sair.
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("/offline")));
    return;
  }

  // Estáticos: cache-first com atualização em segundo plano.
  if (isCacheableStatic(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request)
          .then((response) => {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy)).catch(() => undefined);
            return response;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
  }
});
