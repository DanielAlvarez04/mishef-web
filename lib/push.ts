import { API_BASE_URL } from "@/lib/api-base"
import { ensureServiceWorker } from "@/lib/pwa-sw"
import {
  notificationsSupported,
  requestNotificationPermission,
} from "@/lib/notifications"

interface PushKeyResponse {
  enabled: boolean
  publicKey: string | null
}

type PushFailure =
  | "permission"
  | "unsupported"
  | "worker"
  | "vapid"
  | "push-service"
  | "api"
  | "incomplete"
  | null

const FAILURE_KEY = "np-push-failed-at"
const RETRY_AFTER_MS = 5 * 60_000

let lastPushFailure: PushFailure = null

/** Convierte la clave VAPID base64url en el buffer que espera PushManager. */
function urlBase64ToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (value.length % 4)) % 4)
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/")
  const raw = window.atob(base64)
  const buffer = new ArrayBuffer(raw.length)
  const output = new Uint8Array(buffer)

  for (let index = 0; index < raw.length; index += 1) {
    output[index] = raw.charCodeAt(index)
  }

  return output
}

function debugPush(message: string, error?: unknown) {
  if (process.env.NODE_ENV === "production") return

  console.warn(`[push] ${message}`, error ?? "")
}

function recentlyFailed(): boolean {
  try {
    const value = Number(window.sessionStorage.getItem(FAILURE_KEY))
    return Number.isFinite(value) && Date.now() - value < RETRY_AFTER_MS
  } catch {
    return false
  }
}

function markFailure(reason: PushFailure, message: string, error?: unknown) {
  lastPushFailure = reason

  try {
    window.sessionStorage.setItem(FAILURE_KEY, String(Date.now()))
  } catch {
    // Sin sessionStorage se reintenta en la siguiente llamada.
  }

  debugPush(message, error)
}

function clearFailure() {
  lastPushFailure = null

  try {
    window.sessionStorage.removeItem(FAILURE_KEY)
  } catch {
    // Sin sessionStorage no hay nada que limpiar.
  }
}

async function getPushPublicKey(): Promise<PushKeyResponse | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/push/public-key`, {
      credentials: "include",
      cache: "no-store",
    })

    if (!response.ok) {
      debugPush(`/push/public-key respondió ${response.status}`)
      return null
    }

    return (await response.json()) as PushKeyResponse
  } catch (error) {
    debugPush("No se pudo leer /push/public-key", error)
    return null
  }
}

async function getServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null

  try {
    let registration = await navigator.serviceWorker.getRegistration("/")

    // En desarrollo el worker de producción (`sw.js`) se desregistra para no
    // cachear chunks; se usa uno mínimo que solo atiende push.
    if (process.env.NODE_ENV !== "production") {
      const scriptUrl =
        registration?.active?.scriptURL ??
        registration?.installing?.scriptURL ??
        registration?.waiting?.scriptURL

      if (registration && !scriptUrl?.endsWith("/push-sw.js")) {
        await registration.unregister()
        registration = undefined
      }

      if (!registration) {
        registration = await navigator.serviceWorker.register("/push-sw.js", {
          scope: "/",
          updateViaCache: "none",
        })
      }
    }

    // En producción el registro lo centraliza `lib/pwa-sw`; si todavía no
    // existe (una pestaña abierta antes del deploy), se registra por el mismo
    // camino para no duplicarlo.
    if (process.env.NODE_ENV === "production" && !registration) {
      registration = (await ensureServiceWorker()) ?? undefined
    }

    // En la primera visita el worker puede estar registrándose o instalándose.
    if (!registration || !registration.active) {
      registration =
        (await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<undefined>((resolve) =>
            setTimeout(() => resolve(undefined), 5_000)
          ),
        ])) ?? (await navigator.serviceWorker.getRegistration("/"))
    }

    if (!registration?.active) {
      debugPush("El service worker no quedó activo")
      return null
    }

    return registration
  } catch (error) {
    debugPush("No se pudo registrar/leer el service worker", error)
    return null
  }
}

/**
 * Asegura que este dispositivo tenga una suscripción Web Push registrada.
 *
 * Es idempotente: si el navegador ya tiene una suscripción, solo la vuelve a
 * enviar a la API para asociarla al usuario/organización actual. Los reintentos
 * automáticos se pausan 5 minutos después de un fallo; una acción manual
 * (`force`) siempre vuelve a intentar.
 */
export async function syncPushSubscription(force = false): Promise<boolean> {
  if (!notificationsSupported()) {
    markFailure("unsupported", "El navegador no soporta Notification")
    return false
  }

  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    markFailure(
      "unsupported",
      "El navegador no soporta Service Worker/PushManager"
    )
    return false
  }

  if (Notification.permission !== "granted") {
    markFailure(
      "permission",
      `Permiso de notificaciones: ${Notification.permission}`
    )
    return false
  }

  if (!force && recentlyFailed()) {
    debugPush("Se omite el reintento automático tras un fallo reciente")
    return false
  }

  const registration = await getServiceWorkerRegistration()
  if (!registration) {
    markFailure("worker", "No hay service worker activo")
    return false
  }

  const config = await getPushPublicKey()
  if (!config?.enabled || !config.publicKey) {
    markFailure(
      "vapid",
      "La API no devolvió una llave VAPID habilitada"
    )
    return false
  }

  let subscription: PushSubscription | null = null

  try {
    subscription = await registration.pushManager.getSubscription()
  } catch (error) {
    markFailure("push-service", "No se pudo leer la suscripción actual", error)
    return false
  }

  if (!subscription) {
    try {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(config.publicKey),
      })
    } catch (error) {
      // En Brave suele ser el ajuste «Use Google services for push messaging».
      // En Chromium sin servicios de Google o con la red bloqueada, también.
      markFailure("push-service", "pushManager.subscribe falló", error)
      return false
    }
  }

  const json = subscription.toJSON()
  const p256dh = json.keys?.p256dh
  const auth = json.keys?.auth

  if (!json.endpoint || !p256dh || !auth) {
    markFailure("incomplete", "La suscripción del navegador vino incompleta")
    return false
  }

  try {
    const response = await fetch(`${API_BASE_URL}/push/subscriptions`, {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: { p256dh, auth },
      }),
    })

    if (!response.ok) {
      markFailure(
        "api",
        `POST /push/subscriptions respondió ${response.status}`
      )
      return false
    }

    clearFailure()
    return true
  } catch (error) {
    markFailure(
      "api",
      "No se pudo registrar la suscripción en la API",
      error
    )
    return false
  }
}

/** Pide permiso y registra el push; el clic del usuario es el gesto requerido. */
export async function enableOrderNotifications(): Promise<boolean> {
  const granted = await requestNotificationPermission()
  if (!granted) {
    markFailure(
      "permission",
      "El usuario no concedió permiso o el navegador lo bloqueó"
    )
    return false
  }

  return syncPushSubscription(true)
}

/** `true` si este navegador ya tiene una suscripción push local. */
export async function hasPushSubscription(): Promise<boolean> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    return false
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration("/")
    const subscription = await registration?.pushManager.getSubscription()

    return Boolean(subscription)
  } catch {
    return false
  }
}

/** Envía un push de prueba a las suscripciones del usuario actual. */
export async function testPushNotification(): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE_URL}/push/test`, {
      method: "POST",
      credentials: "include",
      cache: "no-store",
    })

    if (!response.ok) {
      markFailure("api", `POST /push/test respondió ${response.status}`)
      return false
    }

    const data = (await response.json()) as { sent?: number }

    if ((data.sent ?? 0) === 0) {
      markFailure(
        "api",
        "La API no encontró suscripciones para este usuario"
      )
      return false
    }

    return true
  } catch (error) {
    markFailure("api", "No se pudo enviar el push de prueba", error)
    return false
  }
}

async function isBraveBrowser(): Promise<boolean> {
  const brave = (
    navigator as Navigator & {
      brave?: { isBrave?: () => Promise<boolean> }
    }
  ).brave

  if (!brave?.isBrave) return false

  try {
    return await brave.isBrave()
  } catch {
    return false
  }
}

/** Explica el último fallo de push con una acción concreta. */
export async function pushSupportHint(): Promise<string> {
  switch (lastPushFailure) {
    case "permission":
      return "El navegador bloqueó las notificaciones. Habilítalas para este sitio desde el candado de la barra de direcciones."
    case "unsupported":
      return "Este navegador no soporta Web Push. En iPhone instala la app en la pantalla de inicio; en escritorio usa Chrome o Edge."
    case "worker":
      return "El service worker aún no está activo. Recarga la página con Ctrl+Shift+R e inténtalo de nuevo."
    case "vapid":
      return "La API no tiene configuradas las llaves VAPID o el proceso no se ha reiniciado después de agregarlas."
    case "push-service":
      if (await isBraveBrowser()) {
        return "Brave bloquea el servicio push de Google. Activa «Use Google services for push messaging» (Usar servicios de Google para mensajería push) en brave://settings/privacy, reinicia Brave y vuelve a intentarlo. También puedes probar en Chrome o Edge."
      }

      return "El navegador no pudo conectar con su servicio de push (FCM/WNS). Revisa red, VPN o proxy, y prueba en Chrome/Edge."
    case "api":
      return "La API rechazó la suscripción. Revisa que VAPID esté configurado y que la API se haya reiniciado."
    case "incomplete":
      return "El navegador devolvió una suscripción incompleta. Vuelve a intentarlo."
    default:
      return "No se pudo activar el push. Revisa los mensajes [push] de la consola."
  }
}

/** Quita la suscripción del dispositivo (al cerrar sesión o desactivarla). */
export async function unsubscribeFromPush(): Promise<void> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return

  try {
    const registration = await navigator.serviceWorker.getRegistration("/")
    const subscription = await registration?.pushManager.getSubscription()

    if (!subscription) return

    try {
      await fetch(`${API_BASE_URL}/push/subscriptions`, {
        method: "DELETE",
        credentials: "include",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      })
    } catch {
      // Aunque la API falle, el navegador deja de recibir el push local.
    }

    await subscription.unsubscribe().catch(() => undefined)
    clearFailure()
  } catch {
    // Un navegador sin soporte no debe bloquear el cierre de sesión.
  }
}
