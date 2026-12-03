/**
 * Etiqueta amigable para una sesión a partir del user-agent.
 *
 * No pretende ser un parser completo: cubre los dispositivos y navegadores
 * habituales. El user-agent no expone el modelo exacto en iPhone ni permite
 * distinguir Windows 10 de 11, así que se usa una etiqueta razonable.
 */
export interface SessionDevice {
  device: string
  client: string | null
}

const UNKNOWN_DEVICE = "Dispositivo desconocido"

function detectDevice(userAgent: string): string | null {
  if (/iPhone/i.test(userAgent)) return "iPhone"
  if (/iPad/i.test(userAgent)) return "iPad"

  if (/Android/i.test(userAgent)) {
    const match = /Android[^;]*;\s*([^;)]+?)(?:\s+Build\/|\))/i.exec(userAgent)
    const model = match?.[1]?.trim()

    if (model && !/^(wv|K|Mobile)$/i.test(model)) return model

    return "Android"
  }

  if (/Windows NT 10\.0/i.test(userAgent)) return "Windows 10/11"
  if (/Windows NT 6\.3/i.test(userAgent)) return "Windows 8.1"
  if (/Windows NT 6\.1/i.test(userAgent)) return "Windows 7"
  if (/Windows/i.test(userAgent)) return "Windows"
  if (/CrOS/i.test(userAgent)) return "ChromeOS"
  if (/Macintosh|Mac OS X/i.test(userAgent)) return "Mac"
  if (/Linux/i.test(userAgent)) return "Linux"

  return null
}

function detectClient(userAgent: string): string | null {
  if (/Edg\//i.test(userAgent)) return "Edge"
  if (/OPR\/|Opera/i.test(userAgent)) return "Opera"
  if (/SamsungBrowser\//i.test(userAgent)) return "Samsung Internet"
  if (/Firefox\/|FxiOS\//i.test(userAgent)) return "Firefox"
  if (/CriOS\//i.test(userAgent)) return "Chrome"
  if (/Chrome\//i.test(userAgent)) return "Chrome"
  if (/Safari\//i.test(userAgent)) return "Safari"

  return null
}

export function describeSessionDevice(
  userAgent: string | null | undefined
): SessionDevice {
  const value = userAgent?.trim()

  if (!value) {
    return { device: UNKNOWN_DEVICE, client: null }
  }

  return {
    device: detectDevice(value) ?? UNKNOWN_DEVICE,
    client: detectClient(value),
  }
}
