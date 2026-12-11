/**
 * Registro y actualización del service worker de la PWA.
 *
 * Equivalente tipado a `registerSW` de vite-plugin-pwa (`virtual:pwa-register`),
 * que no aplica a este stack: Next.js no usa Vite. La API es la misma idea:
 *
 *   registerSW({ onNeedRefresh }) -> update()
 *
 * El SW nunca se activa solo (`skipWaiting` únicamente por mensaje), así que la
 * versión nueva queda en `waiting`. Este módulo decide cuándo mostrarla o
 * cuándo aplicarla en segundo plano (pestaña oculta, sin trabajo pendiente y
 * fuera de las pantallas críticas).
 *
 * Es el único punto de registro: `OfflineProvider` y `push.ts` lo reutilizan
 * con `ensureServiceWorker()` para no registrar dos veces.
 */

export interface RegisterSWOptions {
  /** Hay una versión nueva esperando activación. */
  onNeedRefresh?: () => void
  /** Primera instalación terminada: la app ya puede abrirse sin red. */
  onOfflineReady?: () => void
  /** Registro completado (primera instalación o reutilización). */
  onRegistered?: (registration: ServiceWorkerRegistration) => void
  /** El registro falló; la app sigue funcionando sin offline. */
  onRegisterError?: (error: unknown) => void
}

export interface PwaUpdateController {
  needRefresh: boolean
  update: () => Promise<void>
  dismiss: () => void
}

const SW_URL = "/sw.js"
const SW_SCOPE = "/"

/**
 * Rutas donde una recarga automática puede interrumpir trabajo presencial o
 * mostrar el aviso a clientes. Ahí siempre se pregunta con el banner.
 */
const PROTECTED_PATHS = ["/pos", "/kitchen", "/display"]

/** Revisión de versión al volver a la pestaña, como mucho cada 30 minutos. */
const UPDATE_CHECK_INTERVAL = 30 * 60_000

/** Si `controllerchange` no llega, recarga igualmente tras este margen. */
const RELOAD_FALLBACK_MS = 5_000

const isBrowser = typeof window !== "undefined"
const isProduction = process.env.NODE_ENV === "production"

let registration: ServiceWorkerRegistration | null = null
let registering: Promise<ServiceWorkerRegistration | null> | null = null
let waitingWorker: ServiceWorker | null = null
let options: RegisterSWOptions = {}
let needRefresh = false
let dismissed = false
let autoUpdateBlocked = false
let updating = false
let reloaded = false
let lastUpdateCheck = 0
let visibilityListening = false

const listeners = new Set<() => void>()
const trackedWorkers = new WeakSet<ServiceWorker>()

function emit() {
  for (const listener of listeners) listener()
}

function normalizePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, "")
  return trimmed || "/"
}

function isProtectedPath(pathname: string): boolean {
  const path = normalizePath(pathname)

  return PROTECTED_PATHS.some(
    (protectedPath) =>
      path === protectedPath || path.startsWith(`${protectedPath}/`)
  )
}

function setNeedRefresh(value: boolean) {
  if (needRefresh === value) return

  needRefresh = value
  emit()
}

function reloadOnce() {
  if (!isBrowser || reloaded) return

  reloaded = true
  window.location.reload()
}

/**
 * Activa el worker en espera y recarga una sola vez.
 *
 * Se usa desde el botón "Actualizar" y desde la política automática. No llama
 * a `skipWaiting` en la instalación: el worker ya está esperando.
 */
export async function applyUpdate(): Promise<void> {
  if (!isBrowser || updating) return

  if (!waitingWorker) {
    // Otra pestaña pudo activarlo mientras tanto: recargar alinea la versión.
    reloadOnce()
    return
  }

  updating = true
  setNeedRefresh(false)

  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      () => reloadOnce(),
      { once: true }
    )
  }

  waitingWorker.postMessage({ type: "SKIP_WAITING" })
  window.setTimeout(reloadOnce, RELOAD_FALLBACK_MS)
}

/** "Ahora no": oculta el aviso y bloquea la activación automática de esa versión. */
export function dismissUpdate(): void {
  if (!needRefresh) return

  dismissed = true
  emit()
}

/**
 * Bloquea la actualización automática mientras haya trabajo offline pendiente
 * o una sincronización en curso.
 */
export function setAutoUpdateBlocked(blocked: boolean): void {
  if (autoUpdateBlocked === blocked) return

  autoUpdateBlocked = blocked

  if (!blocked) maybeAutoUpdate()
}

function markWaiting(worker: ServiceWorker) {
  // El mismo worker ya está en espera: no repetir el aviso ni reactivar el
  // auto tras un "Ahora no" dentro de la misma página.
  if (waitingWorker === worker) return

  waitingWorker = worker
  dismissed = false
  setNeedRefresh(true)
  options.onNeedRefresh?.()
  maybeAutoUpdate()
}

function trackWorker(worker: ServiceWorker) {
  if (trackedWorkers.has(worker)) return

  trackedWorkers.add(worker)

  const inspect = () => {
    if (worker.state !== "installed") return

    // Con un worker activo esta instalación es una actualización; sin él es la
    // primera instalación y no hay nada que avisar.
    if (registration?.active || navigator.serviceWorker.controller) {
      markWaiting(worker)
      return
    }

    options.onOfflineReady?.()
  }

  worker.addEventListener("statechange", inspect)
  inspect()
}

function maybeAutoUpdate() {
  if (!isBrowser || !waitingWorker || dismissed || updating) return
  if (autoUpdateBlocked) return
  if (document.visibilityState !== "hidden") return
  if (isProtectedPath(window.location.pathname)) return

  void applyUpdate()
}

function handleVisibilityChange() {
  if (!isBrowser) return

  if (document.visibilityState === "hidden") {
    maybeAutoUpdate()
    return
  }

  // Al volver a la pestaña se busca versión nueva, con límite para no
  // golpear el servidor en cada cambio de foco.
  if (!registration) return
  if (Date.now() - lastUpdateCheck < UPDATE_CHECK_INTERVAL) return

  lastUpdateCheck = Date.now()
  void registration.update().catch(() => undefined)
}

async function register(): Promise<ServiceWorkerRegistration | null> {
  if (!isBrowser || !isProduction || !("serviceWorker" in navigator)) {
    return null
  }

  try {
    const current = await navigator.serviceWorker.register(SW_URL, {
      scope: SW_SCOPE,
      updateViaCache: "none",
    })

    registration = current
    lastUpdateCheck = Date.now()

    current.addEventListener("updatefound", () => {
      if (current.installing) trackWorker(current.installing)
    })

    if (current.installing) trackWorker(current.installing)
    if (current.waiting) markWaiting(current.waiting)

    options.onRegistered?.(current)

    // El callback pudo registrarse después de detectar el worker en espera.
    if (needRefresh && !dismissed) options.onNeedRefresh?.()

    return current
  } catch (error) {
    // Un fallo no debe romper la app: se pierde el arranque offline.
    registering = null
    options.onRegisterError?.(error)
    return null
  }
}

/**
 * Registra el SW una sola vez y devuelve la registración compartida.
 * En desarrollo no registra nada (se mantiene el comportamiento actual).
 */
export function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!isBrowser || !isProduction || !("serviceWorker" in navigator)) {
    return Promise.resolve(null)
  }

  if (!visibilityListening) {
    visibilityListening = true
    document.addEventListener("visibilitychange", handleVisibilityChange)
  }

  if (registration) return Promise.resolve(registration)
  if (!registering) registering = register()

  return registering
}

/**
 * API equivalente a `virtual:pwa-register`: registra el SW y devuelve la
 * función de actualización.
 */
export function registerSW(next?: RegisterSWOptions): () => Promise<void> {
  if (next) options = { ...options, ...next }

  void ensureServiceWorker()

  if (needRefresh && !dismissed) options.onNeedRefresh?.()

  return applyUpdate
}

export function subscribeToUpdate(listener: () => void): () => void {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

/** Snapshot estable para `useSyncExternalStore`. */
export function getUpdateSnapshot(): boolean {
  return needRefresh && !dismissed
}
