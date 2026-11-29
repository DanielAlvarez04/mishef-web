/** Forma con la que se dibuja una mesa en el plano del salón. */
export type DiningTableShape = "ROUND" | "SQUARE" | "BAR"

/** Vista que abre el selector de mesas del POS. */
export type TablePickerView = "SALON" | "CARDS"

/**
 * Lienzo lógico donde se guardan las posiciones. Las medidas de cada mesa
 * también viven en estas unidades y se convierten a porcentajes al dibujar.
 */
export const SALON_CANVAS = { width: 1000, height: 625 } as const

/** Zona del salón (Salón, Terraza, Barra...). */
export interface DiningZone {
  id: string
  name: string
  sortOrder: number
  isActive: boolean
  tableCount?: number
}

/** Mesa física del salón y sus cuentas abiertas. */
export interface DiningTable {
  id: string
  organizationId: string
  branchId: string
  number: string
  zoneId: string | null
  zone: { id: string; name: string } | null
  shape: DiningTableShape
  /** Posición y tamaño en el lienzo lógico de 1000 × 625. */
  posX: number
  posY: number
  width: number
  height: number
  seats: number
  isActive: boolean
  sortOrder: number
  activeOrders: Array<{
    id: string
    status: string
    channel: string
    tableNumber: string | null
    customerName: string | null
    partySize: number
    total: string
    createdAt: string
  }>
}

export function tableLabel(table: DiningTable): string {
  return `${table.shape === "BAR" ? "Barra" : "Mesa"} ${table.number}`
}
