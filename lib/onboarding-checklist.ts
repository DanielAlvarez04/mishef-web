/**
 * Estado y persistencia del checklist «Primeros pasos».
 *
 * Los cuatro escenarios se completan con eventos de sus tours. El servidor
 * solo aporta la fecha de alta del negocio para decidir cuándo mostrar el
 * checklist; no marca pasos como hechos para permitir repetir el escenario.
 */

export interface OnboardingChecklistStatus {
  /** Categorías de artículos propias, activas y no core. */
  hasCategories: boolean
  /** Artículos activos y no archivados. */
  hasArticles: boolean
  /** El negocio ya tiene a alguien más además del dueño. */
  hasTeam: boolean
  /** Alta del negocio, para limitar el checklist a cuentas nuevas. */
  organizationCreatedAt: string | null
}

export const ONBOARDING_CHECKLIST_ITEMS = {
  article: "article",
  presentations: "presentations",
  posOrder: "pos-order",
  user: "user",
} as const

export type OnboardingChecklistItemId =
  (typeof ONBOARDING_CHECKLIST_ITEMS)[keyof typeof ONBOARDING_CHECKLIST_ITEMS]

const STORAGE_PREFIX = "np:onboarding-checklist:v2"
/** Marca de sesión que deja el final del onboarding para reiniciar el tour. */
export const ONBOARDING_RESET_KEY = "np:onboarding-reset"

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}:${userId}`
}

export function readChecklistDone(userId: string): string[] {
  if (typeof window === "undefined") return []

  try {
    const raw = window.localStorage.getItem(storageKey(userId))
    if (!raw) return []

    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []

    return parsed.filter((id): id is string => typeof id === "string")
  } catch {
    return []
  }
}

export function writeChecklistDone(userId: string, ids: string[]) {
  if (typeof window === "undefined") return

  try {
    window.localStorage.setItem(
      storageKey(userId),
      JSON.stringify([...new Set(ids)])
    )
  } catch {
    // Sin persistencia (modo privado): el progreso dura esta sesión.
  }
}

export function markChecklistDone(userId: string, id: string) {
  writeChecklistDone(userId, [...readChecklistDone(userId), id])
}

export function resetChecklistDone(userId: string) {
  if (typeof window === "undefined") return

  try {
    window.localStorage.removeItem(storageKey(userId))
  } catch {
    // Sin persistencia no hay nada que borrar.
  }
}

/** Lo llama el final del onboarding, justo antes de volver al panel. */
export function requestOnboardingReset() {
  if (typeof window === "undefined") return

  try {
    window.sessionStorage.setItem(ONBOARDING_RESET_KEY, "1")
  } catch {
    // Sin sessionStorage el tour igual arranca por la URL.
  }
}

/** El checklist lo consume una sola vez al montar. */
export function consumeOnboardingReset(): boolean {
  if (typeof window === "undefined") return false

  try {
    const pending = window.sessionStorage.getItem(ONBOARDING_RESET_KEY) === "1"

    if (pending) window.sessionStorage.removeItem(ONBOARDING_RESET_KEY)

    return pending
  } catch {
    return false
  }
}
