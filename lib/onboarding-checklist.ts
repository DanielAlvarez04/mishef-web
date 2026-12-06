/**
 * Estado y persistencia del checklist «Primeros pasos».
 *
 * Los pasos que se pueden deducir del servidor viven en la API. Los que solo
 * ocurren en el navegador (ver el cobro sin confirmar o instalar la PWA) se
 * guardan por usuario en `localStorage`.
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
  categoryArticle: "category-article",
  posCheckout: "pos-checkout",
  installApp: "install-app",
  team: "team",
} as const

export type OnboardingChecklistItemId =
  (typeof ONBOARDING_CHECKLIST_ITEMS)[keyof typeof ONBOARDING_CHECKLIST_ITEMS]

const STORAGE_PREFIX = "np:onboarding-checklist:v1"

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
