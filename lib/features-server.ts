import { cache } from "react"

import { apiFetch } from "@/lib/api"
import { DEFAULT_FEATURES, normalizeFeatureOverrides } from "@/lib/features"

/**
 * Funciones efectivas de la organización en el servidor.
 *
 * `cache` evita repetir `/features` entre el layout y las páginas que también
 * necesitan saber qué tabs mostrar. Si la API falla, se usan los defaults para
 * no bloquear el panel.
 */
export const getEffectiveFeatures = cache(
  async (): Promise<Record<string, boolean>> => {
    try {
      const response = await apiFetch("/features")

      if (!response.ok) return DEFAULT_FEATURES

      return {
        ...DEFAULT_FEATURES,
        ...normalizeFeatureOverrides(await response.json()),
      }
    } catch {
      return DEFAULT_FEATURES
    }
  }
)
