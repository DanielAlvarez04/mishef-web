import {
  SALON_CANVAS,
  type DiningTable,
  type DiningTableShape,
  type DiningZone,
} from "./tables"

/** Clave de la pestaña para mesas sin zona. */
export const NO_ZONE_KEY = "__none__"

/** Cuadrícula de imán para mover mesas. */
export const SALON_SNAP = 25

export interface ZoneCanvas {
  width: number
  height: number
}

export interface SalonZoneGroup {
  key: string
  id: string | null
  name: string
  sortOrder: number
  canvasWidth: number
  canvasHeight: number
  tables: DiningTable[]
}

export type SalonTableStatus =
  | "FREE"
  | "RESERVED"
  | "OCCUPIED"
  | "PREPARING"

/** Modo del plano del salón. `edit` solo se usa en Configuración. */
export type SalonTableMode =
  | "select"
  | "change"
  | "merge"
  | "separate"
  | "edit"
  | "browse"

export const SALON_STATUS_LABELS: Record<SalonTableStatus, string> = {
  FREE: "Libre",
  RESERVED: "Reservada",
  OCCUPIED: "Ocupada",
  PREPARING: "En preparación",
}

/** Estilos del cuerpo de la mesa según su estado operativo. */
export const SALON_STATUS_CLASSES: Record<SalonTableStatus, string> = {
  FREE: "border-border bg-secondary text-secondary-foreground",
  RESERVED:
    "border-violet-500/60 bg-violet-500/15 text-violet-950 dark:text-violet-100",
  OCCUPIED:
    "border-amber-500/60 bg-amber-500/15 text-amber-950 dark:text-amber-100",
  PREPARING:
    "border-sky-500/60 bg-sky-500/15 text-sky-950 dark:text-sky-100",
}

/** Punto de color del estado, compartido por plano, tarjetas y leyenda. */
export const SALON_STATUS_DOT: Record<SalonTableStatus, string> = {
  FREE: "bg-muted-foreground/50",
  RESERVED: "bg-violet-500",
  OCCUPIED: "bg-amber-500",
  PREPARING: "bg-sky-500",
}

/** Etiqueta corta para espacios reducidos (plano y tarjetas). */
export const SALON_STATUS_SHORT: Record<SalonTableStatus, string> = {
  FREE: "Libre",
  RESERVED: "Reservada",
  OCCUPIED: "Ocupada",
  PREPARING: "Cocina",
}

/** Agrupa las mesas por zona y agrega «Sin zona» si hace falta. */
export function groupTablesByZone(
  zones: DiningZone[],
  tables: DiningTable[]
): SalonZoneGroup[] {
  const groups: SalonZoneGroup[] = zones.map((zone) => ({
    key: zone.id,
    id: zone.id,
    name: zone.name,
    sortOrder: zone.sortOrder,
    canvasWidth: zone.canvasWidth,
    canvasHeight: zone.canvasHeight,
    tables: tables.filter((table) => table.zoneId === zone.id),
  }))

  const loose = tables.filter((table) => !table.zoneId)

  if (loose.length > 0) {
    groups.push({
      key: NO_ZONE_KEY,
      id: null,
      name: "Sin zona",
      sortOrder: Number.MAX_SAFE_INTEGER,
      canvasWidth: SALON_CANVAS.width,
      canvasHeight: SALON_CANVAS.height,
      tables: loose,
    })
  }

  return groups.sort((a, b) => a.sortOrder - b.sortOrder)
}

/** Convierte las unidades lógicas a porcentajes del lienzo de la zona. */
export function tablePosition(table: DiningTable, canvas: ZoneCanvas) {
  return {
    left: `${(table.posX / canvas.width) * 100}%`,
    top: `${(table.posY / canvas.height) * 100}%`,
    width: `${(table.width / canvas.width) * 100}%`,
    height: `${(table.height / canvas.height) * 100}%`,
  }
}

export function snapValue(value: number, step = SALON_SNAP) {
  return Math.round(value / step) * step
}

/** Estado operativo de la mesa; la reserva no tapa una cuenta abierta. */
export function tableStatus(table: DiningTable): SalonTableStatus {
  if (table.activeOrders.some((order) => (order.rounds?.length ?? 0) > 0)) {
    return "PREPARING"
  }

  if (table.activeOrders.length > 0 || table.activeGroup) return "OCCUPIED"

  if (table.reservation) return "RESERVED"

  return "FREE"
}

export interface SalonTableInteraction {
  status: SalonTableStatus
  occupied: boolean
  hasOpenAccount: boolean
  current: boolean
  selected: boolean
  showCurrent: boolean
  disabled: boolean
  otherOrder: DiningTable["activeOrders"][number] | null
  groupPartners: Array<{ table: { id: string; number: string } }>
  fullStatus: string
  title: string
}

/**
 * Estado e interacción de una mesa para el plano y las tarjetas.
 *
 * Ambas vistas deben compartir esta derivación para que la mesa actual, las
 * mesas deshabilitadas, los grupos y las mesas ocupadas se comporten igual.
 */
export function tableInteraction(
  table: DiningTable,
  {
    mode,
    current,
    selected,
    currentOrderId,
  }: {
    mode: SalonTableMode
    current: ReadonlySet<string>
    selected: ReadonlySet<string>
    currentOrderId?: string | null
  }
): SalonTableInteraction {
  const status = tableStatus(table)
  const currentTable = current.has(table.id)
  const selectedTable = selected.has(table.id)
  const showCurrent =
    currentTable &&
    (mode === "merge" || mode === "separate"
      ? selectedTable
      : selected.size === 0)
  const otherOrder =
    table.activeOrders.find((order) => order.id !== currentOrderId) ?? null
  const occupied = status === "OCCUPIED" || status === "PREPARING"
  const hasOpenAccount =
    table.activeOrders.length > 0 ||
    (table.activeGroup?.orders.length ?? 0) > 0
  const disabled =
    mode === "edit"
      ? false
      : mode === "separate" || mode === "merge"
        ? false
        : mode === "browse"
          ? !hasOpenAccount
          : mode === "select"
            ? occupied && !hasOpenAccount
            : occupied && !currentTable
  const groupPartners =
    table.activeGroup?.tables.filter((row) => row.table.id !== table.id) ?? []
  const fullStatus =
    mode === "edit" && !table.isActive
      ? "Inactiva"
      : SALON_STATUS_LABELS[status]
  const title = [
    `${table.shape === "BAR" ? "Barra" : "Mesa"} ${table.number}`,
    `${table.seats} asiento${table.seats === 1 ? "" : "s"}`,
    fullStatus,
    showCurrent ? "Actual" : null,
    (mode === "select" || mode === "browse") &&
    occupied &&
    hasOpenAccount
      ? "Abre su cuenta"
      : null,
    groupPartners.length > 0
      ? `Junto a ${groupPartners
          .map((row) => `Mesa ${row.table.number}`)
          .join(", ")}`
      : null,
    otherOrder?.customerName ?? table.reservation?.customerName ?? null,
  ]
    .filter(Boolean)
    .join(" · ")

  return {
    status,
    occupied,
    hasOpenAccount,
    current: currentTable,
    selected: selectedTable,
    showCurrent,
    disabled,
    otherOrder,
    groupPartners,
    fullStatus,
    title,
  }
}

export type SalonSizePreset = "S" | "M" | "L"

/** Tamaños sugeridos por forma. El lienzo de la zona los escala después. */
export function sizePreset(
  shape: DiningTableShape,
  preset: SalonSizePreset
): { width: number; height: number } {
  if (shape === "BAR") {
    if (preset === "S") return { width: 140, height: 48 }
    if (preset === "L") return { width: 240, height: 72 }
    return { width: 180, height: 60 }
  }

  if (shape === "RECT") {
    if (preset === "S") return { width: 64, height: 48 }
    if (preset === "L") return { width: 110, height: 84 }
    return { width: 84, height: 64 }
  }

  const size = preset === "S" ? 48 : preset === "L" ? 84 : 64

  return { width: size, height: size }
}

/** Preset que corresponde al tamaño actual (el más cercano). */
export function presetForTable(table: DiningTable): SalonSizePreset {
  const presets: SalonSizePreset[] = ["S", "M", "L"]
  // En una mesa rotada 90/270, el ancho guardado es el alto original.
  const baseWidth =
    table.rotation % 180 === 0 ? table.width : table.height

  return presets.reduce((closest, preset) => {
    const current = sizePreset(table.shape, preset)
    const best = sizePreset(table.shape, closest)

    return Math.abs(current.width - baseWidth) <
      Math.abs(best.width - baseWidth)
      ? preset
      : closest
  }, "M")
}

/** Intercambia ancho y alto cuando la orientación es 90 o 270. */
export function rotateDimensions(
  width: number,
  height: number,
  rotation: number
) {
  return rotation % 180 === 0
    ? { width, height }
    : { width: height, height: width }
}

/**
 * Posiciones de las sillas alrededor de la mesa, en porcentajes del nodo.
 * Redondas: distribuidas en círculo. Rectangulares: arriba/abajo o a los
 * lados según la rotación.
 */
export function chairPositions(
  shape: DiningTableShape,
  seats: number,
  rotation = 0
) {
  const total = Math.max(1, Math.min(seats, 50))

  if (shape === "ROUND") {
    return Array.from({ length: total }, (_, index) => {
      const angle = -Math.PI / 2 + (index / total) * Math.PI * 2

      return {
        left: 50 + Math.cos(angle) * 44,
        top: 50 + Math.sin(angle) * 44,
      }
    })
  }

  const vertical = rotation % 180 !== 0
  const startCount = Math.ceil(total / 2)
  const endCount = total - startCount
  const positions: Array<{ left: number; top: number }> = []

  for (let index = 0; index < startCount; index += 1) {
    positions.push(
      vertical
        ? { left: 7, top: ((index + 1) / (startCount + 1)) * 100 }
        : { left: ((index + 1) / (startCount + 1)) * 100, top: 7 }
    )
  }

  for (let index = 0; index < endCount; index += 1) {
    positions.push(
      vertical
        ? { left: 93, top: ((index + 1) / (endCount + 1)) * 100 }
        : { left: ((index + 1) / (endCount + 1)) * 100, top: 93 }
    )
  }

  return positions
}

/**
 * Primer hueco libre en la cuadrícula de la zona, alineado al imán. Si no
 * cabe ninguna mesa, devuelve el origen para que el usuario la arrastre.
 */
export function firstFreePosition(
  tables: DiningTable[],
  width: number,
  height: number,
  canvas: ZoneCanvas = SALON_CANVAS
) {
  for (let y = SALON_SNAP; y + height <= canvas.height; y += SALON_SNAP) {
    for (let x = SALON_SNAP; x + width <= canvas.width; x += SALON_SNAP) {
      const overlaps = tables.some(
        (table) =>
          x < table.posX + table.width &&
          x + width > table.posX &&
          y < table.posY + table.height &&
          y + height > table.posY
      )

      if (!overlaps) return { posX: x, posY: y }
    }
  }

  return { posX: SALON_SNAP, posY: SALON_SNAP }
}
