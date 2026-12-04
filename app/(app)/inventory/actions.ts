"use server"

import { apiFetch } from "@/lib/api"
import type {
  Equivalence,
  ImportIngredientsMode,
  Recipe,
  UnitCode,
} from "@/lib/catalog"
import { apiErrorMessage } from "@/lib/http-error"
import { mutateApi, readApi, type ActionResult } from "@/lib/server-api"
import { requireUser } from "@/lib/session"

const INVENTORY_PATHS = ["/inventory"]

function text(formData: FormData, key: string): string | undefined {
  const value = formData.get(key)
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  return trimmed === "" ? undefined : trimmed
}

function numeric(formData: FormData, key: string): number | undefined {
  const value = text(formData, key)
  if (value === undefined) return undefined
  const parsed = Number(value.replace(",", "."))
  return Number.isFinite(parsed) ? parsed : Number.NaN
}

export interface IngredientPosPresentation {
  presentationId?: string
  name: string
  price: number
  /** El precio se editó y no debe seguir al extra global. */
  priceOverridden?: boolean
  priceAdjust?: number
}

export interface IngredientPosInput {
  name?: string
  categoryId: string
  price: number
  taxRate?: number
  presentations?: IngredientPosPresentation[]
}

export interface IngredientPosData extends IngredientPosInput {
  itemId: string
}

export interface IngredientPresentationInput {
  id?: string
  name: string
  sku?: string | null
  isDefault?: boolean
  isActive?: boolean
  sortOrder?: number
  unitCost?: number | null
  minStock?: number | null
  maxStock?: number | null
  locationId?: string | null
  extraPrice?: number
}

export interface IngredientPresentationSummary {
  id: string
  name: string
  isDefault?: boolean
  isActive?: boolean
  sortOrder?: number
}

export async function createIngredient(
  formData: FormData,
  pos?: IngredientPosInput,
  presentations?: IngredientPresentationInput[]
): Promise<
  ActionResult<{
    id: string
    soldItemId?: string | null
    presentations?: IngredientPresentationSummary[]
  }>
> {
  return mutateApi<{
    id: string
    soldItemId?: string | null
    presentations?: IngredientPresentationSummary[]
  }>("/inventory/ingredients", "POST", {
    name: text(formData, "name"),
    notes: text(formData, "notes"),
    displayUnit: text(formData, "displayUnit") as UnitCode,
    categoryId: text(formData, "categoryId"),
    locationId: text(formData, "locationId"),
    unitCost: numeric(formData, "unitCost"),
    maxStock: numeric(formData, "maxStock"),
    currentStock: numeric(formData, "currentStock") ?? 0,
    minStock: numeric(formData, "minStock") ?? 0,
    ...(presentations && presentations.length > 0 ? { presentations } : {}),
    ...(pos ? { pos } : {}),
  }, INVENTORY_PATHS)
}

/** Receta que produce el insumo (o `null` si no tiene). */
export async function getIngredientRecipe(
  ingredientId: string
): Promise<ActionResult<Recipe | null>> {
  const result = await readApi<Recipe[]>(
    `/catalog/recipes?producesIngredientId=${encodeURIComponent(
      ingredientId
    )}&includeInactive=true`
  )

  if (!result.ok) {
    return { ok: false, message: result.message }
  }

  return { ok: true, data: result.data?.[0] ?? null }
}

/** Datos del artículo POS vinculado a un insumo (o `null`). */
export async function getIngredientPos(
  ingredientId: string
): Promise<ActionResult<IngredientPosData | null>> {
  return readApi<IngredientPosData | null>(
    `/inventory/ingredients/${ingredientId}/pos`
  )
}

/** Publica o actualiza el artículo POS del insumo. */
export async function saveIngredientPos(
  ingredientId: string,
  pos: IngredientPosInput
): Promise<ActionResult<{ itemId: string }>> {
  return mutateApi<{ itemId: string }>(
    `/inventory/ingredients/${ingredientId}/pos`,
    "PUT",
    pos,
    INVENTORY_PATHS
  )
}

export interface BulkIngredientInput {
  name: string
  displayUnit: UnitCode
  /** Obligatoria: define el prefijo del SKU generado. */
  categoryId: string
  locationId?: string
  unitCost?: number
  maxStock?: number
  currentStock: number
  minStock: number
}

/** Alta masiva de ingredientes (una sola llamada, validada en la API). */
export async function createIngredientsBulk(
  ingredients: BulkIngredientInput[]
): Promise<ActionResult> {
  return mutateApi(
    "/inventory/ingredients/bulk",
    "POST",
    { ingredients },
    INVENTORY_PATHS
  )
}

export interface IngredientUpdateInput {
  name?: string
  notes?: string
  displayUnit?: UnitCode
  categoryId?: string
  locationId?: string
  unitCost?: number
  maxStock?: number
  minStock?: number
  isActive?: boolean
  presentations?: IngredientPresentationInput[]
}

export async function updateIngredient(
  id: string,
  input: Partial<IngredientUpdateInput>
): Promise<
  ActionResult<{ presentations?: IngredientPresentationSummary[] }>
> {
  return mutateApi<{ presentations?: IngredientPresentationSummary[] }>(
    `/inventory/ingredients/${id}`,
    "PATCH",
    input,
    INVENTORY_PATHS
  )
}

export async function deactivateIngredient(id: string): Promise<ActionResult> {
  return mutateApi(
    `/inventory/ingredients/${id}`,
    "DELETE",
    undefined,
    INVENTORY_PATHS
  )
}

/** Elimina insumos definitivamente (hard delete, incluye su kardex). */
export async function deleteIngredients(
  ids: string[],
  coreIds: string[] = []
): Promise<ActionResult<{ deletedCount: number }>> {
  return mutateApi<{ deletedCount: number }>(
    "/inventory/ingredients/bulk-delete",
    "POST",
    { ids, coreIds },
    INVENTORY_PATHS
  )
}

/**
 * Reactiva un insumo desactivado.
 *
 * El PATCH del API pone `locationId` a `null` cuando no se envía, así que hay
 * que reenviar la ubicación actual para no perderla.
 */
export async function activateIngredient(
  id: string,
  locationId?: string | null
): Promise<ActionResult> {
  return mutateApi(
    `/inventory/ingredients/${id}`,
    "PATCH",
    { isActive: true, locationId: locationId ?? "" },
    INVENTORY_PATHS
  )
}

export interface AdjustmentInput {
  ingredientId: string
  /** Presentación; si se omite se usa la predeterminada. */
  presentationId?: string
  /** Cantidad con signo; negativa para salidas. */
  quantity: string
  unit?: UnitCode
  reason: string
  dedupeKey?: string
}

export async function adjustStock(
  input: AdjustmentInput
): Promise<ActionResult> {
  return mutateApi(
    "/inventory/movements",
    "POST",
    {
      ingredientId: input.ingredientId,
      ...(input.presentationId ? { presentationId: input.presentationId } : {}),
      quantity: input.quantity,
      unit: input.unit,
      reason: input.reason,
      ...(input.dedupeKey ? { dedupeKey: input.dedupeKey } : {}),
    },
    INVENTORY_PATHS
  )
}

export interface EquivalenceInput {
  fromUnit: UnitCode
  toUnit: UnitCode
  factor: number
  note?: string
}

export async function createEquivalence(
  ingredientId: string,
  input: EquivalenceInput
): Promise<ActionResult> {
  return mutateApi(
    `/inventory/ingredients/${ingredientId}/equivalences`,
    "POST",
    input,
    INVENTORY_PATHS
  )
}

/**
 * Lectura bajo demanda para el diálogo de equivalencias (no se puede llamar a
 * la API desde el navegador porque la sesión vive en cookies httpOnly).
 */
export async function getEquivalences(
  ingredientId: string
): Promise<ActionResult<Equivalence[]>> {
  await requireUser()

  try {
    const response = await apiFetch(
      `/inventory/ingredients/${ingredientId}/equivalences`
    )
    const text = await response.text()
    let payload: unknown = null

    try {
      payload = text ? JSON.parse(text) : null
    } catch {
      payload = null
    }

    if (!response.ok) {
      return {
        ok: false,
        message: apiErrorMessage(
          payload,
          "No se pudieron cargar las equivalencias"
        ),
      }
    }

    return { ok: true, data: payload as Equivalence[] }
  } catch {
    return {
      ok: false,
      message: "No se pudo contactar con la API. Inténtalo de nuevo.",
    }
  }
}

export async function deleteEquivalence(
  ingredientId: string,
  equivalenceId: string
): Promise<ActionResult> {
  return mutateApi(
    `/inventory/ingredients/${ingredientId}/equivalences/${equivalenceId}`,
    "DELETE",
    undefined,
    INVENTORY_PATHS
  )
}

/** Importa ingredientes desde CSV. */
export async function importIngredientsFromCsv(
  csv: string,
  mode: ImportIngredientsMode = "exclude"
): Promise<ActionResult> {
  return mutateApi(
    "/inventory/ingredients/import-csv",
    "POST",
    { csv, mode },
    INVENTORY_PATHS
  )
}

/** Lista categorías de ingredientes de la organización. */
export async function listIngredientCategories(): Promise<
  ActionResult<Array<{ id: string; name: string; description: string | null; isCore: boolean; isActive: boolean; sortOrder: number }>>
> {
  await requireUser()
  try {
    const response = await apiFetch("/inventory/ingredient-categories")
    const text = await response.text()
    let payload: unknown = null
    try {
      payload = text ? JSON.parse(text) : null
    } catch {
      payload = null
    }
    if (!response.ok) {
      return {
        ok: false,
        message: "No se pudieron cargar las categorías de ingredientes",
      }
    }
    return { ok: true, data: payload as Array<{ id: string; name: string; description: string | null; isCore: boolean; isActive: boolean; sortOrder: number }> }
  } catch {
    return { ok: false, message: "No se pudo contactar con la API" }
  }
}

/** Lista ubicaciones de ingredientes de la organización. */
export async function listIngredientLocations(): Promise<
  ActionResult<Array<{ id: string; name: string; description: string | null; isCore: boolean; isActive: boolean; sortOrder: number }>>
> {
  await requireUser()
  try {
    const response = await apiFetch("/inventory/ingredient-locations")
    const text = await response.text()
    let payload: unknown = null
    try {
      payload = text ? JSON.parse(text) : null
    } catch {
      payload = null
    }
    if (!response.ok) {
      return {
        ok: false,
        message: "No se pudieron cargar las ubicaciones de ingredientes",
      }
    }
    return { ok: true, data: payload as Array<{ id: string; name: string; description: string | null; isCore: boolean; isActive: boolean; sortOrder: number }> }
  } catch {
    return { ok: false, message: "No se pudo contactar con la API" }
  }
}
