import type { KitchenDeliveryPolicy } from "@/lib/kitchen-config"

/** Respuesta de `GET /kitchen/settings`. */
export interface KitchenSettings {
  /** Tiempo manual configurado por el negocio. */
  prepMinutes: number
  /** Minutos máximos de espera en cola antes de empezar. */
  queueMinutes: number
  source: "MANUAL" | "HISTORICAL"
  /** Ordenar la cola por urgencia en lugar de llegada. */
  suggestOrder: boolean
  deliveryPolicy?: KitchenDeliveryPolicy
  historical: KitchenHistoricalStats
  /** Tiempo base realmente en uso ahora mismo. */
  effectiveMinutes: number
  usingHistorical: boolean
}

export interface KitchenHistoricalStats {
  averageMinutes: number | null
  averageDeliveryMinutes?: number | null
  averagePickupMinutes?: number | null
  averageHoldMinutes?: number | null
  samples: number
  itemSamples?: number
  days: number
  minRounds: number
  minDays: number
  windowDays: number
  available: boolean
}

export const PREP_SOURCE_LABELS: Record<KitchenSettings["source"], string> = {
  MANUAL: "Tiempo manual",
  HISTORICAL: "Promedio histórico",
}
