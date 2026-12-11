/**
 * Avisos sonoros y vibración de la operación.
 *
 * Los sonidos se generan con Web Audio para no depender de archivos ni de
 * precarga: funcionan igual en escritorio, tablet y teléfono. El navegador
 * bloquea el audio hasta que haya una interacción del usuario, así que los
 * componentes llaman a `unlockNotificationAudio` en el primer gesto.
 */

type NotificationSound = "order" | "ready"

let sharedContext: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null

  if (sharedContext) return sharedContext

  try {
    const AudioContextClass =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext

    if (!AudioContextClass) return null

    sharedContext = new AudioContextClass()
    return sharedContext
  } catch {
    return null
  }
}

/** Desbloquea el audio tras el primer gesto del usuario. */
export function unlockNotificationAudio() {
  const context = getAudioContext()

  if (context?.state === "suspended") {
    void context.resume().catch(() => undefined)
  }
}

interface Tone {
  frequency: number
  at: number
  duration: number
}

const SOUNDS: Record<NotificationSound, Tone[]> = {
  // Dos notas ascendentes: llegó una comanda nueva a cocina.
  order: [
    { frequency: 880, at: 0, duration: 0.18 },
    { frequency: 1174.66, at: 0.2, duration: 0.32 },
  ],
  // Tres notas cortas: una ronda está lista para entregar.
  ready: [
    { frequency: 1046.5, at: 0, duration: 0.14 },
    { frequency: 1318.5, at: 0.16, duration: 0.14 },
    { frequency: 1568, at: 0.32, duration: 0.3 },
  ],
}

/** Reproduce una campanilla breve; ignora el error si el audio está bloqueado. */
export function playNotificationSound(kind: NotificationSound) {
  const context = getAudioContext()

  if (!context) return

  if (context.state === "suspended") {
    void context.resume().catch(() => undefined)
  }

  const start = context.currentTime + 0.02

  for (const tone of SOUNDS[kind]) {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const noteStart = start + tone.at
    const noteEnd = noteStart + tone.duration

    oscillator.type = "sine"
    oscillator.frequency.setValueAtTime(tone.frequency, noteStart)

    gain.gain.setValueAtTime(0.0001, noteStart)
    gain.gain.exponentialRampToValueAtTime(0.25, noteStart + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd)

    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(noteStart)
    oscillator.stop(noteEnd + 0.02)
  }
}

/**
 * Hace vibrar el dispositivo si lo soporta. iOS Safari no expone la API, así
 * que se degrada en silencio y queda el aviso visual y sonoro.
 */
export function vibrateNotification(pattern: number | number[] = [180, 70, 180]) {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // Algunos navegadores lanzan si la API existe pero está restringida.
  }
}

/** `true` si el navegador puede mostrar notificaciones del sistema. */
export function notificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window
}

/** Permiso actual, o `unsupported` si el navegador no expone la API. */
export function notificationPermission(): NotificationPermission | "unsupported" {
  if (!notificationsSupported()) return "unsupported"
  return Notification.permission
}

/** Pide permiso; devuelve `true` solo si quedó concedido. */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!notificationsSupported()) return false
  if (Notification.permission === "granted") return true
  if (Notification.permission === "denied") return false

  try {
    return (await Notification.requestPermission()) === "granted"
  } catch {
    return false
  }
}

/**
 * Muestra una notificación del sistema.
 *
 * En Android y en la PWA instalada hay que usar el service worker; en
 * escritorio y en desarrollo `new Notification` es el respaldo.
 */
export async function showSystemNotification(
  title: string,
  options: NotificationOptions & {
    /** Ruta que se abre al tocar la notificación. */
    url?: string
    vibrate?: number | number[]
    renotify?: boolean
  } = {}
): Promise<boolean> {
  if (!notificationsSupported() || Notification.permission !== "granted") {
    return false
  }

  const { url, ...rest } = options
  const data = {
    ...(typeof rest.data === "object" && rest.data ? rest.data : {}),
    url: url ?? "/pos",
  }
  const payload: NotificationOptions & {
    vibrate?: number | number[]
    renotify?: boolean
  } = {
    icon: "/icons/icon-192-v3.png",
    badge: "/icons/icon-192-v3.png",
    ...rest,
    data,
    vibrate: options.vibrate ?? [180, 70, 180],
  }

  try {
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.getRegistration()

      if (registration) {
        await registration.showNotification(title, payload)
        return true
      }
    }
  } catch {
    // Sin service worker se intenta el constructor directo.
  }

  try {
    new Notification(title, payload)
    return true
  } catch {
    return false
  }
}

/** `true` si la pestaña no está visible o la ventana perdió el foco. */
export function pageIsUnfocused(): boolean {
  if (typeof document === "undefined") return false

  return document.visibilityState === "hidden" || !document.hasFocus()
}
