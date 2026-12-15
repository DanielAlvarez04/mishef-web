import type { OrderChannel } from "./orders"

/** Chips que puede mostrar la comanda del POS. */
export type PosServiceChipKey = "DINE_IN" | "COUNTER" | "PHONE" | "TAKEAWAY"

export interface ServiceTypeOption {
  /** Valor que se guarda en `Organization.serviceTypes`. */
  value: string
  label: string
  /** Chip equivalente en la comanda; `null` si no se muestra en el POS. */
  posChip: { key: PosServiceChipKey; label: string } | null
}

/**
 * Tipos de servicio del negocio.
 *
 * Los valores se conservan tal como estaban en los datos existentes. Las
 * opciones de entrega y venta en línea se guardan, pero nunca generan un chip
 * en la comanda del POS.
 */
export const SERVICE_TYPES: readonly ServiceTypeOption[] = [
  {
    value: "servicio en mesa",
    label: "Servicio en mesa",
    posChip: { key: "DINE_IN", label: "Mesa" },
  },
  {
    value: "mostrador",
    label: "Mostrador",
    posChip: { key: "COUNTER", label: "Mostrador" },
  },
  {
    value: "drive-thru",
    label: "Drive-Thru",
    posChip: { key: "PHONE", label: "Drive-Thru" },
  },
  {
    value: "para llevar",
    label: "Para llevar",
    posChip: { key: "TAKEAWAY", label: "Para llevar" },
  },
  {
    value: "entrega a domicilio propia",
    label: "Entrega a domicilio",
    posChip: null,
  },
  {
    value: "entrega mediante plataformas",
    label: "Entrega mediante plataformas",
    posChip: null,
  },
  {
    value: "venta en línea",
    label: "Venta en línea",
    posChip: null,
  },
]

export const SERVICE_TYPE_VALUES: readonly string[] = SERVICE_TYPES.map(
  (option) => option.value
)

export const POS_CHIP_LABELS: Record<PosServiceChipKey, string> = {
  DINE_IN: "Mesa",
  COUNTER: "Mostrador",
  PHONE: "Drive-Thru",
  TAKEAWAY: "Para llevar",
}

export interface PosServiceChip {
  key: PosServiceChipKey
  label: string
  serviceType: string
}

const DEFAULT_POS_CHIPS: PosServiceChip[] = SERVICE_TYPES.flatMap((option) =>
  option.posChip
    ? [{ ...option.posChip, serviceType: option.value }]
    : []
)

/**
 * Chips de la comanda según los servicios configurados.
 *
 * Si la organización aún no configuró servicios (o solo eligió opciones que no
 * se muestran en la comanda), se devuelven los cuatro chips por defecto para
 * que el POS siga siendo operable.
 */
export function posServiceChips(
  serviceTypes: readonly string[] | null | undefined
): PosServiceChip[] {
  const selected = new Set(
    (serviceTypes ?? [])
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean)
  )
  const chips = DEFAULT_POS_CHIPS.filter((chip) =>
    selected.has(chip.serviceType)
  )

  return chips.length > 0 ? chips : DEFAULT_POS_CHIPS
}

export function serviceTypeLabel(value: string): string {
  const normalized = value.trim().toLowerCase()
  const option = SERVICE_TYPES.find((item) => item.value === normalized)

  return option?.label ?? value
}

/** Traduce el chip de la comanda al canal que entiende la API. */
export function chipToOrder(chip: PosServiceChipKey): {
  channel: OrderChannel
  isTakeaway: boolean
} {
  switch (chip) {
    case "DINE_IN":
      return { channel: "DINE_IN", isTakeaway: false }
    case "PHONE":
      return { channel: "PHONE", isTakeaway: true }
    case "TAKEAWAY":
      return { channel: "COUNTER", isTakeaway: true }
    case "COUNTER":
    default:
      return { channel: "COUNTER", isTakeaway: false }
  }
}

/** Chip que corresponde a una cuenta ya abierta. */
export function chipFromOrder(
  channel: OrderChannel,
  isTakeaway: boolean
): PosServiceChipKey {
  if (channel === "DINE_IN") return "DINE_IN"
  if (channel === "PHONE") return "PHONE"
  if (channel === "COUNTER") return isTakeaway ? "TAKEAWAY" : "COUNTER"

  // Las cuentas antiguas de domicilio no tienen chip propio; se muestran como
  // mostrador solo para conservar el estado de la comanda.
  return "COUNTER"
}
