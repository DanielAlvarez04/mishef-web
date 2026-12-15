/**
 * Tipos y límites de sucursales.
 *
 * Este módulo lo importan también componentes de cliente, así que no debe
 * depender de `next/headers` ni de `lib/api`. Los helpers de servidor viven en
 * `lib/branch-server.ts`.
 */

import type { TablePickerView } from "./tables"

/**
 * Límites de uso justo para sucursales (espejo de
 * `api/src/branches/branch-limits.ts`).
 */
export const MAX_ACTIVE_BRANCHES = 5
export const RECOMMENDED_USERS_PER_BRANCH = 15

export type CashMode = "SHARED" | "PER_CASHIER"

export interface Branch {
  id: string
  name: string
  address: string | null
  phone: string | null
  isActive: boolean
  /** Porcentaje de propina sugerido en el POS (0 = sin sugerencia). */
  defaultTipPercent?: number
  /** Vista que abre el selector de mesas del POS. */
  tablePickerView?: TablePickerView
  /** Caja compartida por sucursal o una caja independiente por cajero. */
  cashMode?: CashMode
  userCount?: number
  createdAt?: string
}
