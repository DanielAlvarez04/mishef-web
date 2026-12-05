/** Tipos de la pantalla de cliente. */

import type { PaymentMethod } from "./orders"

export interface PosDisplayInfo {
  id: string
  name: string
  branchId: string | null
  branch?: { name: string } | null
  /** Enlace para abrir la pantalla; `null` en pantallas antiguas sin token. */
  url: string | null
  lastSeenAt: string | null
  stateUpdatedAt: string | null
  createdAt: string
}

export interface PosDisplayCreated {
  id: string
  name: string
  token: string
  url: string
}

export interface PosDisplayState {
  sessionKey: string
  items: Array<{ name: string; quantity: number; price: number }>
  /** Neto antes de impuesto; en estados antiguos coincide con el total. */
  subtotal?: number
  tax?: number
  total: number
  pricesIncludeTax?: boolean
  customerName: string | null
  tipPercent: number | null
  paymentMethod: PaymentMethod | null
  confirmedAt: string | null
  updatedAt: string
}

export interface PosDisplayPublic {
  organizationName: string
  /** Moneda del negocio para formatear los importes en la pantalla. */
  currency: string
  branchName: string | null
  displayName: string
  state: PosDisplayState | null
  menus: Array<{ id: string; name: string; description: string | null }>
}
