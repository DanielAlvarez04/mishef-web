import { format, isValid, parseISO } from "date-fns"
import { es } from "date-fns/locale"

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/

/**
 * Convierte un `yyyy-MM-dd` (o un ISO con hora) a una fecha local.
 *
 * No usamos `new Date("2026-12-07")` porque lo interpreta como UTC y en México
 * puede mostrar el día anterior. Construimos la fecha con los componentes
 * locales y así el calendario y el input oculto siempre coinciden.
 */
export function toLocalDate(value?: string | null): Date | undefined {
  if (!value) return undefined

  const match = ISO_DATE.exec(value)
  if (match) {
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    return isValid(date) ? date : undefined
  }

  const parsed = parseISO(value)
  return isValid(parsed) ? parsed : undefined
}

/** Fecha local en formato `yyyy-MM-dd` (el que espera la API). */
export function toISODate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

/** Fecha de hoy en la zona horaria del navegador. */
export function todayISO(): string {
  return toISODate(new Date())
}

export function isISODate(value: string | undefined | null): value is string {
  return Boolean(value && ISO_DATE.test(value))
}

/** “7 de diciembre de 2026” para el trigger del date picker. */
export function formatLongDate(date: Date): string {
  return format(date, "d 'de' MMMM 'de' y", { locale: es })
}

/** “7 dic 2026”. */
export function formatShortDate(date: Date): string {
  return format(date, "d MMM y", { locale: es })
}

/** “Del 1 dic 2026 al 7 dic 2026” (o solo el día si es el mismo). */
export function formatDateRangeLabel(from: Date, to: Date): string {
  if (toISODate(from) === toISODate(to)) return formatShortDate(from)
  return `Del ${formatShortDate(from)} al ${formatShortDate(to)}`
}
