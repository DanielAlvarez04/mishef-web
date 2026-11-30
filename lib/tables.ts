/** Forma con la que se dibuja una mesa en el plano del salón. */
export type DiningTableShape = "ROUND" | "SQUARE" | "RECT" | "BAR"

/** Vista que abre el selector de mesas del POS. */
export type TablePickerView = "SALON" | "CARDS"

/**
 * Lienzo lógico por defecto. Cada zona puede tener su propio tamaño; este es
 * el que se usa al crear zonas nuevas y como respaldo para datos antiguos.
 */
export const SALON_CANVAS = { width: 1000, height: 600 } as const

/** Zona del salón (Salón, Terraza, Barra...). */
export interface DiningZone {
  id: string
  name: string
  sortOrder: number
  canvasWidth: number
  canvasHeight: number
  isActive: boolean
  tableCount?: number
}

/** Reserva activa de una mesa. */
export interface DiningTableReservation {
  id: string
  customerName: string
  partySize: number
  reservedFor: string
  notes: string | null
  status: string
}

/** Mesa física del salón y sus cuentas abiertas. */
export interface DiningTable {
  id: string
  organizationId: string
  branchId: string
  number: string
  zoneId: string | null
  zone: {
    id: string
    name: string
    canvasWidth: number
    canvasHeight: number
  } | null
  shape: DiningTableShape
  /** Posición y tamaño en el lienzo lógico de la zona. */
  posX: number
  posY: number
  width: number
  height: number
  /** Orientación en grados: 0, 90, 180 o 270. */
  rotation: number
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
    /** Rondas que siguen en cocina (disparadas, preparando o listas). */
    rounds?: Array<{ id: string }>
  }>
  /** Grupo de mesas activo al que pertenece esta mesa. */
  activeGroup?: {
    id: string
    label: string | null
    status: string
    tables: Array<{ table: { id: string; number: string } }>
    orders: Array<{ id: string }>
  } | null
  reservation?: DiningTableReservation | null
}

export function tableLabel(table: DiningTable): string {
  return `${table.shape === "BAR" ? "Barra" : "Mesa"} ${table.number}`
}
