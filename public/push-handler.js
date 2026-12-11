/**
 * Handlers compartidos de Web Push.
 *
 * Los usan el service worker de producción (`sw.js`, con caché offline) y el
 * worker mínimo de desarrollo (`push-sw.js`, sin caché).
 */

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload = {};

  try {
    payload = event.data.json();
  } catch {
    payload = {
      title: "Pedido listo",
      body: event.data.text(),
      url: "/pos",
    };
  }

  const title = payload.title || "Pedido listo";
  const options = {
    body: payload.body || "Cocina terminó la comanda.",
    icon: "/icons/icon-192-v3.png",
    badge: "/icons/icon-192-v3.png",
    tag: payload.tag || "order-ready",
    renotify: true,
    vibrate: payload.vibrate || [180, 70, 180],
    data: { url: payload.url || "/pos" },
  };

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        const focused = clients.some((client) => client.focused);

        if (focused && !payload.force) return undefined;

        return self.registration.showNotification(title, options);
      })
  );
});

/** Abre o enfoca la app al tocar una notificación del sistema. */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const target = new URL(
    event.notification.data?.url || "/pos",
    self.location.origin
  ).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        const existing = clients.find(
          (client) => new URL(client.url).origin === self.location.origin
        );

        if (existing) {
          return existing.focus().then(() => {
            if ("navigate" in existing) {
              return existing.navigate(target).catch(() => undefined);
            }
            return undefined;
          });
        }

        return self.clients.openWindow(target);
      })
  );
});
