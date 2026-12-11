/**
 * Service Worker de Naranja Pimienta (plan.md §7).
 *
 * Actualizaciones: este worker NO llama a `skipWaiting()` durante `install`.
 * La versión nueva queda en estado `waiting` hasta que la página envía
 * `{ type: "SKIP_WAITING" }` desde el aviso "Hay una nueva versión
 * disponible". Así una pestaña abierta nunca cambia de versión a media venta.
 *
 * El archivo es la fuente: `scripts/build-sw.mjs` sustituye
 * `__NP_SW_BUILD__` por el BUILD_ID de Next y genera `public/sw.js`.
 *
 * Reglas de seguridad:
 * - Solo se cachean recursos estáticos propios (chunks con hash, CSS e iconos).
 * - La navegación va siempre a la red; las únicas excepciones son /pos y
 *   /kitchen, que se conservan para reabrirlos sin conexión y se borran al
 *   cambiar de sesión.
 * - Nada de credenciales, cookies ni datos personales entran en la caché
 *   estática; las copias del POS y la cocina se eliminan al iniciar o cerrar
 *   sesión.
 * - /api y /mcp nunca se cachean ni se sirven desde caché.
 */
const SW_BUILD = "__NP_SW_BUILD__";
const CACHE = "np-static-v3";
const POS_CACHE = "np-pos-v1";
const KITCHEN_CACHE = "np-kitchen-v1";
const POS_PATH = "/pos";
const KITCHEN_PATH = "/kitchen";
const SHELLS = {
  [POS_PATH]: { path: POS_PATH, cache: POS_CACHE },
  [KITCHEN_PATH]: { path: KITCHEN_PATH, cache: KITCHEN_CACHE },
};
const OFFLINE_URL = "/offline.html";

// Push y clic de notificación viven en un archivo compartido con `push-sw.js`
// (el worker mínimo que se usa en desarrollo).
importScripts("/push-handler.js");

const PRECACHE = [
  OFFLINE_URL,
  "/icons/icon-180-v3.png",
  "/icons/icon-192-v3.png",
  "/icons/icon-512-v3.png",
  "/icons/icon-maskable-512-v3.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // Si un recurso falla no se rompe la instalación del SW.
      .then((cache) =>
        Promise.all(
          PRECACHE.map((url) =>
            cache.add(new Request(url, { cache: "reload" })).catch(() => null)
          )
        )
      )
    // Sin `skipWaiting()`: la versión nueva espera a que la página lo pida.
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key !== CACHE && key !== POS_CACHE && key !== KITCHEN_CACHE
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;

  // El aviso de actualización manda este mensaje al worker en `waiting`.
  if (data === "SKIP_WAITING" || data?.type === "SKIP_WAITING") {
    event.waitUntil(
      (async () => {
        // Un tick antes de activar: si `skipWaiting()` se ejecuta en el mismo
        // task que el `visibilitychange` que originó el aviso, Chromium puede
        // diferir la activación y el worker se queda en `waiting`.
        await new Promise((resolve) => setTimeout(resolve, 0));
        await self.skipWaiting();
      })()
    );
    return;
  }

  const shell =
    data?.type === "CACHE_POS"
      ? SHELLS[POS_PATH]
      : data?.type === "CACHE_KITCHEN"
        ? SHELLS[KITCHEN_PATH]
        : null;

  if (shell) {
    event.waitUntil(
      fetch(shell.path, { credentials: "same-origin" })
        .then(async (response) => {
          // Un redirect a /login no es una copia válida de la pantalla.
          if (!response.ok || response.redirected) return;
          const cache = await caches.open(shell.cache);
          await cache.put(shell.path, response);
        })
        .catch(() => undefined)
    );
  }
});

/** Cache-first para assets con hash (inmutables). */
async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE);
    cache.put(request, response.clone());
  }
  return response;
}

/** Sirve lo cacheado y refresca en segundo plano. */
async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);

  const network = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);

  return cached ?? (await network) ?? Response.error();
}

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // API de la app y servidores MCP: siempre a la red, sin caché.
  if (
    url.pathname === "/api" ||
    url.pathname.startsWith("/api/") ||
    url.pathname === "/mcp" ||
    url.pathname.startsWith("/mcp/")
  ) {
    return;
  }

  // Navegación: red primero, sin cachear HTML autenticado.
  // Excepción: /pos y /kitchen se conservan para poder reabrirlos sin red.
  // Son HTML autenticado y se borran al iniciar/cerrar sesión
  // (`clearOfflineShells`).
  if (request.mode === "navigate") {
    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    const shell = Object.prototype.hasOwnProperty.call(SHELLS, pathname)
      ? SHELLS[pathname]
      : null;

    if (shell) {
      event.respondWith(
        fetch(request)
          .then((response) => {
            // Un redirect a /login no es una copia válida de la pantalla.
            if (response.ok && !response.redirected) {
              const copy = response.clone();
              event.waitUntil(
                caches
                  .open(shell.cache)
                  .then((cache) => cache.put(shell.path, copy))
                  .catch(() => undefined)
              );
            }
            return response;
          })
          .catch(async () => {
            const cached = await caches.match(shell.path, {
              cacheName: shell.cache,
            });
            if (cached) return cached;

            const offline = await caches.match(OFFLINE_URL);
            return (
              offline ??
              new Response("Sin conexión", {
                status: 503,
                headers: { "content-type": "text/plain; charset=utf-8" },
              })
            );
          })
      );
      return;
    }

    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE);
        const offline = await cache.match(OFFLINE_URL);
        return (
          offline ??
          new Response("Sin conexión", {
            status: 503,
            headers: { "content-type": "text/plain; charset=utf-8" },
          })
        );
      })
    );
    return;
  }

  // Chunks de Next.js: el nombre incluye el hash del contenido.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // Iconos de la app.
  if (url.pathname.startsWith("/icons/")) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  // El resto (RSC, API, datos) va directo a la red.
});
