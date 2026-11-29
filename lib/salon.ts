import {
  SALON_CANVAS,
  type DiningTable,
  type DiningTableShape,
  type DiningZone,
} from "./tables"

/** Clave de la pestaña para mesas sin zona. */
export const NO_ZONE_KEY = "__none__"

export interface SalonZoneGroup {
  key: string
  id: string | null
  name: string
  sortOrder: number
  tables: DiningTable[]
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
    tables: tables.filter((table) => table.zoneId === zone.id),
  }))

  const loose = tables.filter((table) => !table.zoneId)

  if (loose.length > 0) {
    groups.push({
      key: NO_ZONE_KEY,
      id: null,
      name: "Sin zona",
      sortOrder: Number.MAX_SAFE_INTEGER,
      tables: loose,
    })
  }

  return groups.sort((a, b) => a.sortOrder - b.sortOrder)
}

/** Convierte las unidades lógicas a porcentajes del lienzo. */
export function tablePosition(table: DiningTable) {
  return {
    left: `${(table.posX / SALON_CANVAS.width) * 100}%`,
    top: `${(table.posY / SALON_CANVAS.height) * 100}%`,
    width: `${(table.width / SALON_CANVAS.width) * 100}%`,
    height: `${(table.height / SALON_CANVAS.height) * 100}%`,
  }
}

export type SalonSizePreset = "S" | "M" | "L"

/** Tamaños sugeridos por forma; se usan en el editor. */
export function sizePreset(
  shape: DiningTableShape,
  preset: SalonSizePreset
): { width: number; height: number } {
  if (shape === "BAR") {
    if (preset === "S") return { width: 200, height: 70 }
    if (preset === "L") return { width: 380, height: 90 }
    return { width: 280, height: 80 }
  }

  const size = preset === "S" ? 90 : preset === "L" ? 160 : 120

  return { width: size, height: size }
}

/** Preset que corresponde a un tamaño actual (el más cercano). */
export function presetForTable(table: DiningTable): SalonSizePreset {
  const presets: SalonSizePreset[] = ["S", "M", "L"]

  return presets.reduce((closest, preset) => {
    const current = sizePreset(table.shape, preset)
    const best = sizePreset(table.shape, closest)

    return Math.abs(current.width - table.width) <
      Math.abs(best.width - table.width)
      ? preset
      : closest
  }, "M")
}

/**
 * Primer hueco libre en una cuadrícula simple, para que una mesa nueva no
 * aparezca encima de otra. Solo considera las mesas de la misma zona.
 */
export function firstFreePosition(
  tables: DiningTable[],
  width: number,
  height: number
) {
  const stepX = 30
  const stepY = 30

  for (let y = 40; y + height <= SALON_CANVAS.height; y += stepY) {
    for (let x = 40; x + width <= SALON_CANVAS.width; x += stepX) {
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

  return { posX: 40, posY: 40 }
}
