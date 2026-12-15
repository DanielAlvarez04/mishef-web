/**
 * Catálogo de funciones visibles por organización.
 *
 * Los defaults son globales: todos los negocios empiezan igual. El superadmin
 * puede guardar excepciones por organización desde `/platform/features`.
 */
export type FeatureGroup = "service" | "application" | "settings"

export interface FeatureDefinition {
  key: string
  label: string
  description?: string
  group: FeatureGroup
  path?: string
  default: boolean
}

/** Organización con sus overrides para la matriz del superadmin. */
export interface PlatformFeatureOrganization {
  id: string
  name: string
  slug: string
  /** El negocio de demostración siempre tiene todas las funciones activas. */
  isDemo?: boolean
  overrides: Record<string, boolean>
  /** Funciones activadas por los objetivos del onboarding. */
  goalFeatures?: Record<string, boolean>
}

export const FEATURE_GROUP_LABELS: Record<FeatureGroup, string> = {
  service: "Servicio",
  application: "Aplicación",
  settings: "Configuración",
}

export const FEATURE_CATALOG: FeatureDefinition[] = [
  { key: "dashboard", label: "Dashboard", group: "service", path: "/dashboard", default: true },
  { key: "menus", label: "Menús", group: "service", path: "/menus", default: true },
  { key: "menu.digital", label: "Menú digital", description: "Carta pública, QR general y QR por mesa.", group: "service", path: "/settings/menu-digital", default: true },
  { key: "pos", label: "Punto de venta", group: "service", path: "/pos", default: true },
  { key: "pos.payments", label: "Cobros del POS", description: "Botón para cobrar cuentas y registrar pagos.", group: "service", default: true },
  { key: "kitchen", label: "Cocina", group: "service", path: "/kitchen", default: true },
  { key: "catalog", label: "Catálogo", group: "application", path: "/catalog", default: true },
  { key: "catalog.ai", label: "Catálogo IA", group: "application", path: "/catalog/ai", default: false },
  { key: "inventory", label: "Inventario", group: "application", path: "/inventory", default: true },
  { key: "reports", label: "Reportes", group: "application", path: "/reports", default: true },
  { key: "finance", label: "Finanzas", group: "application", path: "/finance", default: true },
  { key: "attendance", label: "Asistencia", group: "application", path: "/attendance", default: true },
  { key: "waste", label: "Merma", group: "application", path: "/waste", default: true },
  { key: "purchases", label: "Compras", group: "application", path: "/purchases", default: false },
  { key: "suppliers", label: "Proveedores", group: "application", path: "/suppliers", default: true },
  { key: "intel", label: "Intel", group: "application", path: "/intel", default: false },
  { key: "intel.notifications", label: "Bandeja Intel", group: "application", path: "/intel/notifications", default: false },
  { key: "intel.anomalies", label: "Anomalías Intel", group: "application", path: "/intel/anomalies", default: false },
  { key: "settings", label: "Configuración", group: "settings", path: "/settings", default: true },
  { key: "users", label: "Usuarios", group: "settings", path: "/users", default: true },
  { key: "customers", label: "Clientes", description: "Cuentas de comensales, registro público e historial.", group: "application", path: "/customers", default: false },
  { key: "loyalty", label: "Fidelización", description: "Cashback, tarjeta digital y canje.", group: "application", path: "/loyalty", default: false },
]

export type FeatureKey = (typeof FEATURE_CATALOG)[number]["key"]

/** Si el padre está apagado, la función hija también. */
export const FEATURE_PARENTS: Record<string, string> = {
  "pos.payments": "pos",
  "catalog.ai": "catalog",
  "intel.notifications": "intel",
  "intel.anomalies": "intel",
  loyalty: "customers",
}

export function isFeatureEnabled(
  features: Record<string, boolean>,
  key: string
): boolean {
  if (features[key] === false) return false

  const parent = FEATURE_PARENTS[key]
  return parent ? isFeatureEnabled(features, parent) : true
}

export const DEFAULT_FEATURES: Record<string, boolean> = Object.fromEntries(
  FEATURE_CATALOG.map((feature) => [feature.key, feature.default])
)

export const FEATURE_KEYS = new Set(
  FEATURE_CATALOG.map((feature) => feature.key)
)

/**
 * Funciones fijas que no se muestran como módulos activables: apagarlas
 * dejaría al negocio sin panel, sin Configuración o sin gestión de usuarios.
 */
export const PROTECTED_FEATURE_KEYS = new Set([
  "dashboard",
  "settings",
  "users",
])

/**
 * Funciones de Intel y sus subfunciones: solo el superadmin puede activarlas
 * por negocio y el onboarding nunca las enciende.
 */
export const SUPERADMIN_ONLY_FEATURE_KEYS = new Set([
  "intel",
  "intel.notifications",
  "intel.anomalies",
  "catalog.ai",
])

/** Módulos que el negocio puede activar o desactivar después del onboarding. */
export const MODULE_FEATURES = FEATURE_CATALOG.filter(
  (feature) =>
    !PROTECTED_FEATURE_KEYS.has(feature.key) &&
    !SUPERADMIN_ONLY_FEATURE_KEYS.has(feature.key)
)

export function isFeatureKey(value: string): value is FeatureKey {
  return FEATURE_KEYS.has(value)
}

export function featureForPath(path: string): string | null {
  const normalized = path.split("?")[0].replace(/\/+$/, "") || "/"

  return (
    [...FEATURE_CATALOG]
      .filter((feature) => feature.path)
      .sort(
        (left, right) => (right.path?.length ?? 0) - (left.path?.length ?? 0)
      )
      .find(
        (feature) =>
          normalized === feature.path ||
          normalized.startsWith(`${feature.path}/`)
      )?.key ?? null
  )
}

export function featureLabel(key: string): string {
  return FEATURE_CATALOG.find((feature) => feature.key === key)?.label ?? key
}

/** Overrides válidos, descartando claves o valores ajenos al catálogo. */
export function normalizeFeatureOverrides(
  input: unknown
): Record<string, boolean> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {}

  const result: Record<string, boolean> = {}

  for (const [key, value] of Object.entries(
    input as Record<string, unknown>
  )) {
    if (isFeatureKey(key) && typeof value === "boolean") {
      result[key] = value
    }
  }

  return result
}
