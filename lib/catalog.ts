import type { ImageAssets } from "./images"

export type UnitDimension = "MASS" | "VOLUME" | "COUNT"

/** Estrategia para resolver insumos repetidos al importar un CSV. */
export type ImportIngredientsMode = "exclude" | "duplicate" | "overwrite"

export type UnitCode =
  | "MG"
  | "G"
  | "KG"
  | "OZ"
  | "LB"
  | "ML"
  | "L"
  | "TSP"
  | "TBSP"
  | "CUP"
  | "FL_OZ"
  | "GAL"
  | "UNIT"
  | "HALF_PIECE"
  | "PAIR"
  | "HALF_DOZEN"
  | "DOZEN"

export interface UnitDefinition {
  code: UnitCode
  /** Símbolo corto que acompaña a las cantidades (g, tsp, pieza). */
  symbol: string
  /** Nombre completo en español. */
  name: string
  dimension: UnitDimension
  /** Cuántas unidades base de la dimensión (g, ml, pieza) representa 1 unidad. */
  factor: number
}

/**
 * Catálogo fijo de unidades de consumo. No se edita desde la aplicación:
 * las equivalencias dentro de una dimensión son estándar. Las conversiones
 * entre dimensiones se configuran por ingrediente en Inventario.
 */
export const UNIT_DEFINITIONS: UnitDefinition[] = [
  // Masa (base: gramo)
  { code: "MG", symbol: "mg", name: "miligramo", dimension: "MASS", factor: 0.001 },
  { code: "G", symbol: "g", name: "gramo", dimension: "MASS", factor: 1 },
  { code: "KG", symbol: "kg", name: "kilogramo", dimension: "MASS", factor: 1000 },
  { code: "OZ", symbol: "oz", name: "onza de masa", dimension: "MASS", factor: 28.349523125 },
  { code: "LB", symbol: "lb", name: "libra", dimension: "MASS", factor: 453.59237 },

  // Volumen (base: mililitro)
  { code: "ML", symbol: "ml", name: "mililitro", dimension: "VOLUME", factor: 1 },
  { code: "L", symbol: "L", name: "litro", dimension: "VOLUME", factor: 1000 },
  { code: "TSP", symbol: "tsp", name: "cucharadita", dimension: "VOLUME", factor: 5 },
  { code: "TBSP", symbol: "tbsp", name: "cucharada", dimension: "VOLUME", factor: 15 },
  { code: "CUP", symbol: "cup", name: "taza", dimension: "VOLUME", factor: 250 },
  { code: "FL_OZ", symbol: "fl oz", name: "onza líquida", dimension: "VOLUME", factor: 29.5735295625 },
  { code: "GAL", symbol: "gal", name: "galón", dimension: "VOLUME", factor: 3785.411784 },

  // Conteo (base: pieza)
  { code: "UNIT", symbol: "pz", name: "pieza", dimension: "COUNT", factor: 1 },
  { code: "HALF_PIECE", symbol: "½ pz", name: "media pieza", dimension: "COUNT", factor: 0.5 },
  { code: "PAIR", symbol: "par", name: "par", dimension: "COUNT", factor: 2 },
  { code: "HALF_DOZEN", symbol: "½ docena", name: "media docena", dimension: "COUNT", factor: 6 },
  { code: "DOZEN", symbol: "docena", name: "docena", dimension: "COUNT", factor: 12 },
]

/** Unidades de la misma dimensión que `unit`. */
export function unitsOfDimension(unit: UnitCode): UnitDefinition[] {
  const dimension = UNIT_DEFINITIONS.find((item) => item.code === unit)?.dimension
  return UNIT_DEFINITIONS.filter((item) => item.dimension === dimension)
}

/**
 * Convierte una cantidad entre unidades de la misma dimensión.
 * Devuelve `null` si alguna unidad no existe o la dimensión no coincide.
 */
export function convertUnitValue(
  value: number,
  from: UnitCode,
  to: UnitCode
): number | null {
  const source = UNIT_DEFINITIONS.find((item) => item.code === from)
  const target = UNIT_DEFINITIONS.find((item) => item.code === to)

  if (!source || !target || source.dimension !== target.dimension) return null

  return roundQuantity((value * source.factor) / target.factor)
}

/** Redondea a la escala de la base de datos (4 decimales). */
export function roundQuantity(value: number): number {
  return Math.round((value + Number.EPSILON) * 10000) / 10000
}

export const UNIT_LABELS: Record<UnitCode, string> = Object.fromEntries(
  UNIT_DEFINITIONS.map((unit) => [unit.code, unit.symbol])
) as Record<UnitCode, string>

export const UNIT_CODES: UnitCode[] = UNIT_DEFINITIONS.map((unit) => unit.code)

/** Opciones planas para el prop `items` de los Select de Base UI. */
export const UNIT_SELECT_ITEMS = UNIT_DEFINITIONS.map((unit) => ({
  value: unit.code,
  label: unit.symbol,
}))

/** Unidades agrupadas por dimensión, en el orden del catálogo. */
export const UNIT_GROUPS: Array<{
  dimension: UnitDimension
  label: string
  baseSymbol: string
  units: UnitDefinition[]
}> = [
  {
    dimension: "MASS",
    label: "Masa",
    baseSymbol: "g",
    units: UNIT_DEFINITIONS.filter((unit) => unit.dimension === "MASS"),
  },
  {
    dimension: "VOLUME",
    label: "Volumen",
    baseSymbol: "ml",
    units: UNIT_DEFINITIONS.filter((unit) => unit.dimension === "VOLUME"),
  },
  {
    dimension: "COUNT",
    label: "Conteo",
    baseSymbol: "pieza",
    units: UNIT_DEFINITIONS.filter((unit) => unit.dimension === "COUNT"),
  },
]

export type CategoryKind = "ARTICLE" | "RECIPE"

export interface Category {
  id: string
  /** Identificador estable de las categorías core (breakfast, sauces…). */
  code: string | null
  name: string
  description: string | null
  /** Token del catálogo de colores (`red-400`, `sky-600`). */
  color: string | null
  isCore: boolean
  kind: CategoryKind
  isActive: boolean
  sortOrder: number
  _count: { items?: number; recipes?: number }
}

export interface Variant {
  id: string
  name: string
  /** SKU propio: el del artículo más el sufijo de la presentación (XVA101A). */
  sku: string | null
  /** Presentación de inventario que descuenta esta variante. */
  presentationId?: string | null
  /** El precio es una excepción y no se sobrescribe con el extra global. */
  priceOverridden?: boolean
  /** Presentación que el menú muestra por defecto. */
  isPrimary: boolean
  priceAdjust: string
  /** Multiplicador del consumo de la receta base. Regular = 1. */
  recipeFactor: string
  /** Costo manual de la presentación; `null` hereda el del artículo. */
  manualCost: string | null
  /** Descripción propia; `null` hereda la del artículo. */
  description: string | null
  /** Minutos de preparación; `null` hereda los del artículo. */
  prepMinutes: number | null
  /** Imagen propia; si es null se usa la imagen base del artículo. */
  imageKey: string | null
  imageUrl: string | null
  /** Variantes optimizadas (AVIF + JPEG) de la imagen propia. */
  imageVariants: ImageAssets | null
  imageName: string | null
  isActive: boolean
  sortOrder: number
}

/** Presentaciones base sugeridas al publicar una receta como artículo. */
export const PRESENTATION_PRESETS: Array<{
  name: string
  recipeFactor: string
}> = [
  { name: "Chico", recipeFactor: "0.8" },
  { name: "Regular", recipeFactor: "1" },
  { name: "Grande", recipeFactor: "1.3" },
]

export interface Unit {
  code: UnitCode
  label: string
  name: string
  dimension: UnitDimension
  factor: string
}

export interface ExtraIngredient {
  id: string
  quantity: string
  ingredient: {
    id: string
    name: string
    baseUnit: UnitCode
    displayUnit: UnitCode
    currentStock?: string
  }
}

export interface Extra {
  id: string
  name: string
  price: string
  isActive: boolean
  ingredients?: ExtraIngredient[]
}

// ---------------------------------------------------------------------------
// Opciones configurables (grupos, valores, efectos y promociones)
// ---------------------------------------------------------------------------

export type OptionSelection = "SINGLE" | "MULTIPLE"
export type OptionEffectAction = "ADD" | "REPLACE" | "REMOVE"
export type PromotionType =
  | "PERCENT"
  | "FIXED"
  | "BOGO"
  | "PAY_X_GET_Y"
  | "SPECIAL_PRICE"
  | "FREE_ITEM"
  | "SECOND_HALF_PRICE"

/** Valor de la biblioteca del negocio (sin precio: el precio es por artículo). */
export interface OptionValue {
  id: string
  name: string
  kitchenLabel: string | null
  /** Presentación del insumo que representa la opción. */
  presentationId?: string | null
  /** Opción «Sin …»: no cobra y quita el ingrediente. */
  isNoOption?: boolean
  sortOrder: number
  isActive: boolean
}

/** Grupo de la biblioteca del negocio ("Salsas", "Proteínas", "Extras"). */
export interface OptionGroup {
  id: string
  name: string
  description: string | null
  /** Si existe, el grupo se administra desde las presentaciones del insumo. */
  ingredientId?: string | null
  sortOrder: number
  isActive: boolean
  values: OptionValue[]
  _count?: { itemGroups: number }
}

/**
 * Los grupos de exclusión ("Sin cebolla", "Sin queso"...) no cambian el precio
 * del artículo: la opción solo quita un ingrediente.
 */
export function isNoPriceOptionGroup(name: string): boolean {
  return /^sin\b/i.test(name.trim())
}

/** Plantillas sugeridas por la app (se copian a la biblioteca al usarlas). */
export interface OptionGroupPreset {
  name: string
  description: string
  values: Array<{ name: string; kitchenLabel?: string }>
}

export interface OptionEffect {
  id?: string
  action: OptionEffectAction
  recipeIngredientId: string | null
  replacesIngredientId: string | null
  ingredientId: string | null
  presentationId?: string | null
  quantity: string | null
  /** Multiplicador de la cantidad al agregar (solo UI; no se persiste). */
  multiplier?: number
  unit?: UnitCode
}

/** Valor del grupo aplicado a un artículo, con su precio y default. */
export interface ItemOptionValue {
  id: string
  /** Valor de la biblioteca; null si es una opción propia del artículo. */
  valueId: string | null
  /** Opción propia del artículo; no modifica la biblioteca. */
  customName: string | null
  priceDelta: string
  /** El precio es una excepción de este artículo. */
  priceOverridden?: boolean
  /** Multiplicador de consumo de la receta (tamaños). */
  scaleFactor: string
  isDefault: boolean
  sortOrder: number
  isActive: boolean
  value: {
    id: string
    name: string
    kitchenLabel: string | null
    presentationId?: string | null
    isNoOption?: boolean
    isActive: boolean
  } | null
  effects?: OptionEffect[]
}

/**
 * Nombre visible de una opción del artículo.
 *
 * Las opciones propias (`customName`) no existen en la biblioteca, así que se
 * muestran con ese nombre tanto en el editor como en la comanda.
 */
export function itemOptionValueName(value: {
  customName: string | null
  value: { name: string } | null
}): string {
  return value.customName ?? value.value?.name ?? "Opción"
}

/** Una opción está disponible si el artículo y la biblioteca la permiten. */
export function isItemOptionValueAvailable(value: {
  isActive: boolean
  value: { isActive: boolean } | null
}): boolean {
  return value.isActive && (!value.value || value.value.isActive)
}

/** Asignación de un grupo a un artículo y sus reglas de selección. */
export interface ItemOptionGroup {
  id: string
  groupId: string
  isRequired: boolean
  selection: OptionSelection
  minSelect: number
  maxSelect: number | null
  sortOrder: number
  group: {
    id: string
    name: string
    description?: string | null
    isActive?: boolean
    ingredientId?: string | null
  }
  values: ItemOptionValue[]
}

export interface ComboPromotion {
  id: string
  name: string
  type: PromotionType
  value: string
  payQuantity: number | null
  getQuantity: number | null
  specialPrice: string | null
  freeItemId: string | null
  freeVariantId: string | null
  discountedItemId: string | null
  discountedVariantId: string | null
  startsAt: string | null
  endsAt: string | null
  daysOfWeek: number[]
  startTime: string | null
  endTime: string | null
  isActive: boolean
}

export const PROMOTION_TYPE_LABELS: Record<PromotionType, string> = {
  PERCENT: "Descuento porcentual",
  FIXED: "Descuento fijo",
  BOGO: "2x1",
  PAY_X_GET_Y: "2x1 / 3x2",
  SPECIAL_PRICE: "Precio especial",
  FREE_ITEM: "Producto gratis",
  SECOND_HALF_PRICE: "Segundo producto al 50 %",
}

export const OPTION_SELECTION_LABELS: Record<OptionSelection, string> = {
  SINGLE: "Elegir una",
  MULTIPLE: "Elegir varias",
}

export interface ItemListItem {
  id: string
  /** Entrada de catálogo compartida con la receta. */
  catalogEntryId: string | null
  name: string
  description: string | null
  sku: string | null
  /** Clave del objeto en R2; se usa para reemplazar o quitar la imagen. */
  imageKey: string | null
  /** URL pública de la imagen en R2. */
  imageUrl: string | null
  /** Variantes optimizadas (AVIF + JPEG) con sus URLs públicas. */
  imageVariants: ImageAssets | null
  /**
   * Nombre legible de la imagen (`snap` + nombre normalizado + fecha). En R2
   * el objeto va hasheado; esto es solo referencia para la futura galería.
   */
  imageName: string | null
  price: string
  /** Costo manual cuando el artículo no tiene receta. */
  manualCost: string | null
  taxRate: string | null
  /** Estación primaria de cocina para el modo Avanzado. */
  defaultStationId: string | null
  isActive: boolean
  /** Marcado manual: el menú público lo muestra como agotado. */
  isSoldOut: boolean
  /** Despublicado como artículo: no aparece en Artículos ni en menús. */
  isArchived: boolean
  isCombo: boolean
  /** Minutos de preparación propios; `null` hereda el tiempo del negocio. */
  prepMinutes: number | null
  sortOrder: number
  category: { id: string; name: string; color: string | null } | null
  variants: Variant[]
  extras: Extra[]
  ingredientExclusions: Exclusion[]
  /** Grupos de opciones configurados (salsas, proteínas, extras, "sin…"). */
  optionGroups?: ItemOptionGroup[]
  /** Promociones del combo (solo combos). */
  promotions?: ComboPromotion[]
  /** Componentes del combo (solo combos). */
  comboComponents?: ComboComponent[]
  /** Combos que usan este artículo como componente. */
  componentOf?: Array<{
    id: string
    combo: { id: string; name: string; isActive: boolean }
  }>
  recipes?: Array<{
    id: string
    name: string
    variantId: string | null
    isActive: boolean
    /** Categoría de la receta (independiente de la del artículo). */
    category: { id: string; name: string } | null
  }>
  /**
   * Menús donde se usa el artículo. La API los devuelve con su estado para
   * distinguir los inactivos igual que se hace con los artículos.
   */
  menus?: Array<{ id: string; name: string; isActive: boolean }>
  _count: { recipes: number }
}

export interface Exclusion {
  id: string
  label: string | null
  ingredient: { id: string; name: string; baseUnit: UnitCode; displayUnit: UnitCode }
}

export interface ComboComponent {
  id: string
  quantity: number
  componentItem: {
    id: string
    name: string
    price: string
    isActive: boolean
    manualCost: string | null
    /** Grupos de opciones del artículo del combo. */
    optionGroups?: ItemOptionGroup[]
  }
  variant: { id: string; name: string; priceAdjust: string } | null
}

export interface RecipeIngredientRef {
  id: string
  name: string
  sku?: string | null
  baseUnit: UnitCode
  displayUnit: UnitCode
  currentStock?: string
  /** Solo para el insumo producido por la receta. */
  minStock?: string
  unitCost?: string | null
  isActive?: boolean
  category?: { id: string; name: string; isCore: boolean } | null
}

export interface RecipeIngredient {
  id: string
  /** `null` = común a todas las presentaciones. */
  variantId: string | null
  variantName: string | null
  /** Presentación del insumo consumido. */
  presentationId: string | null
  /** Presentación del insumo producido a la que aplica (recetas de insumo). */
  scopePresentationId: string | null
  scopePresentationName: string | null
  quantity: string
  label: string | null
  isOptional: boolean
  sortOrder: number
  ingredient: RecipeIngredientRef
  options: RecipeIngredientOption[]
}

export interface RecipeIngredientOption {
  id: string
  quantity: string
  sortOrder: number
  ingredient: RecipeIngredientRef
}

export interface Recipe {
  id: string
  /** Entrada de catálogo compartida con el artículo publicado o el borrador. */
  catalogEntryId: string | null
  name: string
  description: string | null
  /** Notas de preparación, tiempos, conservación, etc. */
  notes: string | null
  /** Imagen propia de la receta (también visible en el tab Recetas). */
  imageKey: string | null
  imageUrl: string | null
  /** Variantes optimizadas (AVIF + JPEG) con sus URLs públicas. */
  imageVariants: ImageAssets | null
  imageName: string | null
  isActive: boolean
  itemId: string | null
  variantId: string | null
  variant?: { id: string; name: string } | null
  categoryId: string | null
  category: { id: string; name: string } | null
  item: {
    id: string
    name: string
    sku: string | null
    price: string
    isActive: boolean
    imageKey: string | null
    imageUrl: string | null
    imageVariants: ImageAssets | null
    isCombo: boolean
    /** Estación primaria de cocina para el modo Avanzado. */
    defaultStationId: string | null
    /** Categoría del artículo (independiente de la de la receta). */
    category: { id: string; name: string } | null
    variants: Variant[]
  } | null
  producesIngredientId: string | null
  producesIngredient: RecipeIngredientRef | null
  yieldQuantity: string | null
  yieldUnit: UnitCode | null
  ingredients: RecipeIngredient[]
  /** Costo estimado de la presentación principal (en la moneda del negocio). */
  estimatedCost: string | null
  hasCompleteCost: boolean
  canComputeConsumption?: boolean
  /** Costo base de cada presentación, sin opciones elegidas. */
  variantCosts: Array<{
    variantId: string
    variantName: string
    estimatedCost: string | null
    hasCompleteCost: boolean
  }>
}

export interface ItemDetail extends ItemListItem {
  extras: Extra[]
  ingredientExclusions: Exclusion[]
  comboComponents: ComboComponent[]
  recipes: Recipe[]
}

/** Alias semántico: en la UI un `Product` del catálogo es un artículo. */
export type ArticleListItem = ItemListItem
export type ArticleDetail = ItemDetail

export interface IngredientPresentation {
  id: string
  name: string
  sku: string | null
  isDefault: boolean
  isActive: boolean
  sortOrder: number
  /** Imagen propia de la presentación (opcional). */
  imageUrl?: string | null
  imageAssetId?: string | null
  currentStock: string
  organizationStock: string
  minStock: string
  maxStock: string | null
  unitCost: string | null
  extraPrice: string
  location: { id: string; name: string; isCore: boolean } | null
  isLowStock: boolean
  branchStocks?: Array<{
    branchId: string
    branch?: { id: string; name: string }
    quantity: string
  }>
}

export interface Ingredient {
  id: string
  name: string
  notes?: string | null
  sku: string | null
  /** Unidad canónica de almacenamiento (G, ML o UNIT). */
  baseUnit: UnitCode
  /** Unidad con la que se muestran y capturan las cantidades. */
  displayUnit: UnitCode
  /** Existencia en la sucursal activa (o el total si no hay sucursal). */
  currentStock: string
  /** Existencia total de la organización (sólo con sucursal activa). */
  organizationStock?: string
  /** Sucursal de la vista actual; `null` = Modo Global (todas las sucursales). */
  branchId?: string | null
  /**
   * Stock por sucursal en la unidad visible. Solo llega con
   * `includeBranchStocks`; lo usa el resumen en Modo Global.
   */
  branchStocks?: Array<{
    branchId: string
    branch?: { id: string; name: string }
    quantity: string
  }>
  minStock: string
  maxStock: string | null
  unitCost: string | null
  /** Presentaciones de la familia; el stock del insumo es el total. */
  presentations?: IngredientPresentation[]
  isActive: boolean
  isLowStock: boolean
  deficit: string
  /** Artículo del POS vinculado (insumo vendible). */
  soldItemId?: string | null
  category: { id: string; name: string; isCore: boolean } | null
  location: { id: string; name: string; isCore: boolean } | null
  /** `inventoryMovements` cuenta solo los movimientos que bloquean el cambio
   *  de unidad base (excluye el alta con stock inicial). */
  _count?: { recipeIngredients: number; inventoryMovements?: number }
}

export interface IngredientVariant {
  id: string
  name: string
  sku: string
  sequence: number
  unitCost: string | null
  minStock: string
  maxStock: string | null
  isActive: boolean
}

export interface IngredientCategory {
  id: string
  name: string
  description: string | null
  isCore: boolean
  isActive: boolean
  sortOrder: number
}

export interface IngredientLocation {
  id: string
  name: string
  description: string | null
  isCore: boolean
  isActive: boolean
  sortOrder: number
}

export interface StockAlert {
  id: string
  name: string
  baseUnit: UnitCode
  displayUnit: UnitCode
  currentStock: string
  minStock: string
  deficit: string
}

export interface Equivalence {
  id: string
  fromUnit: UnitCode
  toUnit: UnitCode
  factor: string
  note: string | null
}

export type MovementType = "ADJUSTMENT" | "CONSUMPTION" | "RETURN" | "PRODUCTION"

export interface InventoryMovement {
  id: string
  type: MovementType
  quantity: string
  stockAfter: string | null
  reason: string | null
  referenceType: string | null
  createdAt: string
  /** Nombre del insumo en el momento del movimiento (snapshot). */
  ingredientName: string
  /** Nombre de la presentación en el momento del movimiento. */
  presentationName?: string | null
  /** Unidad visible del insumo en ese momento. */
  displayUnit: UnitCode
  /** `null` si el producto se eliminó; el kardex se conserva. */
  ingredient: {
    id: string
    name: string
    baseUnit: UnitCode
    displayUnit: UnitCode
  } | null
  /** Sucursal afectada; `null` = movimiento consolidado de la organización. */
  branch?: { id: string; name: string } | null
  /** `null` cuando la cuenta que registró el movimiento ya no existe. */
  user: { id: string; name: string | null; email: string | null } | null
}

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  ADJUSTMENT: "Ajuste",
  CONSUMPTION: "Consumo",
  RETURN: "Devolución",
  PRODUCTION: "Producción",
}

export interface ImportRowError {
  row: number
  column?: string
  message: string
}

export interface ImportResult {
  dryRun: boolean
  totalRows: number
  created: number
  updated: number
  skipped: number
  errors: ImportRowError[]
}

export function canManageCatalog(roles: string[]): boolean {
  return roles.includes("ADMIN") || roles.includes("INVENTORY_MANAGER")
}

export function canManageInventory(roles: string[]): boolean {
  return canManageCatalog(roles)
}

export function unitLabel(unit: UnitCode): string {
  return UNIT_LABELS[unit] ?? unit
}

const moneyFormatters = new Map<string, Intl.NumberFormat>()

/** Formateador por moneda; se cachea porque `Intl` es costoso de crear. */
function moneyFormatter(
  currency: string,
  display: "code" | "narrowSymbol"
): Intl.NumberFormat {
  const code = currency || "MXN"
  const key = `${code}:${display}`
  const cached = moneyFormatters.get(key)
  if (cached) return cached

  let formatter: Intl.NumberFormat
  try {
    formatter = new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: code,
      currencyDisplay: display,
    })
  } catch {
    // Código inválido: se cae a la moneda por defecto del negocio.
    formatter = new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: "MXN",
      currencyDisplay: display,
    })
  }

  moneyFormatters.set(key, formatter)
  return formatter
}

const quantityFormatter = new Intl.NumberFormat("es-MX", {
  maximumFractionDigits: 4,
})

const dateTimeFormatter = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
})

const timeFormatter = new Intl.DateTimeFormat("es-MX", {
  hour: "2-digit",
  minute: "2-digit",
})

/** Solo la hora (`10:32`), para las líneas de tiempo de cocina. */
export function formatTime(value: string): string {
  return timeFormatter.format(new Date(value))
}

/** Importe con el código de la moneda (`MXN 500.00` / `USD 500.00`). */
export type MoneyFormatter = (value: string | number) => string

/**
 * Formatea un importe con la moneda indicada (código ISO 4217).
 *
 * Usa el código (`currencyDisplay: "code"`) en toda la app para no confundir
 * el símbolo «$» entre monedas. En componentes cliente preferir `useMoney()`,
 * que ya trae la moneda de la organización.
 */
export function formatMoney(
  value: string | number,
  currency = "MXN"
): string {
  return moneyFormatter(currency, "code").format(Number(value))
}

/**
 * Importe con solo el símbolo de la moneda (`$1,234.50`).
 *
 * Se usa en Catálogo e Inventario, donde el código ISO (`MXN`) distrae; POS y
 * cobros siguen mostrando el código.
 */
export function formatMoneySymbol(
  value: string | number,
  currency = "MXN"
): string {
  return moneyFormatter(currency, "narrowSymbol").format(Number(value))
}

/**
 * Porcentaje del precio que debe representar el costo para dejar un margen
 * bruto del 65 %.
 */
export const SUGGESTED_COST_SHARE = 0.35

/** Precio sugerido a partir del costo, con un margen bruto del 65 %. */
export function suggestedPriceFromCost(
  cost: number | null,
  taxRate: string | number = 0,
  pricesIncludeTax = true
): number | null {
  if (cost === null || !Number.isFinite(cost)) return null

  const rate = Number(taxRate)
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 0

  return (
    (cost / SUGGESTED_COST_SHARE) *
    (pricesIncludeTax ? 1 + safeRate : 1)
  )
}

/** Quita el IVA a un precio final para obtener el precio neto. */
export function priceWithoutTax(
  price: number | null,
  taxRate: string | number = 0,
  pricesIncludeTax = true
): number | null {
  if (price === null || !Number.isFinite(price)) return null

  if (!pricesIncludeTax) return price

  const rate = Number(taxRate)
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 0

  return price / (1 + safeRate)
}

/** Etiqueta visible del impuesto según cómo se capturen los precios. */
export function taxLabel(pricesIncludeTax: boolean): string {
  return pricesIncludeTax ? "IVA" : "Sales Tax"
}

export function formatQuantity(value: string | number): string {
  return quantityFormatter.format(Number(value))
}

export function formatPercent(value: string | null): string {
  if (value === null) return "Sin impuesto"
  return `${quantityFormatter.format(Number(value) * 100)} %`
}

const marginPercentFormatter = new Intl.NumberFormat("es-MX", {
  style: "percent",
  maximumFractionDigits: 1,
})

/** Porcentaje de margen: recibe una fracción (`0.42` = 42 %). */
export function formatMarginPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—"
  return marginPercentFormatter.format(value)
}

export function formatDateTime(value: string): string {
  return dateTimeFormatter.format(new Date(value))
}



