export interface BusinessTypeGroup {
  label: string
  options: readonly string[]
}

export const BUSINESS_TYPE_GROUPS: readonly BusinessTypeGroup[] = [
  {
    label: "Restaurantes y establecimientos de servicio",
    options: [
      "Restaurante",
      "Taquería",
      "Fonda",
      "Cocina económica",
      "Comida rápida",
      "Pizzería",
      "Marisquería",
      "Antojería",
      "Hamburguesería",
      "Restaurante de comida para llevar",
      "Restaurante de especialidad",
    ],
  },
  {
    label: "Cafés, bebidas y bares",
    options: [
      "Cafetería",
      "Bar",
      "Cervecería",
      "Cantina",
      "Heladería",
      "Nevería",
      "Juguería",
      "Crepería",
    ],
  },
  {
    label: "Panadería y repostería",
    options: [
      "Panadería",
      "Pastelería",
      "Repostería",
      "Chocolatería",
      "Donutería",
    ],
  },
  {
    label: "Producción y servicios de alimentos",
    options: [
      "Cocina oculta (Dark Kitchen)",
      "Servicio de catering",
      "Banquetes y eventos",
      "Comedor industrial o institucional",
      "Servicio de comida preparada",
    ],
  },
  {
    label: "Comercio de alimentos",
    options: [
      "Tienda de alimentos y bebidas",
      "Tienda de productos gourmet",
      "Tienda de productos especializados",
    ],
  },
  {
    label: "Otros",
    options: ["Otro"],
  },
] as const

const BUSINESS_TYPE_ALIASES: Record<string, string> = {
  "negocio de catering": "servicio de catering",
  "negocio de alimentos por encargo": "servicio de comida preparada",
}

export function normalizeBusinessType(value: string) {
  const normalized = value.trim().toLocaleLowerCase("es")
  return BUSINESS_TYPE_ALIASES[normalized] ?? normalized
}

export function businessTypeValue(label: string) {
  return label.toLocaleLowerCase("es")
}

export interface BusinessTypeOption {
  value: string
  label: string
  group: string
  groupOrder: number
  optionOrder: number
}

export interface BusinessTypeSection {
  key: string
  label: string
  items: BusinessTypeOption[]
}

export const BUSINESS_TYPE_OPTIONS: readonly BusinessTypeOption[] =
  BUSINESS_TYPE_GROUPS.flatMap((group, groupOrder) =>
    group.options.map((label, optionOrder) => ({
      value: businessTypeValue(label),
      label,
      group: group.label,
      groupOrder,
      optionOrder,
    }))
  )

const OTHER_OPTION = BUSINESS_TYPE_OPTIONS.find(
  (option) => option.value === "otro"
)

/** Texto para mostrar el tipo guardado; si no está en el catálogo, el valor. */
export function businessTypeLabel(value: string): string {
  const normalized = normalizeBusinessType(value)
  const option = BUSINESS_TYPE_OPTIONS.find(
    (item) =>
      item.value === normalized ||
      normalizeForSearch(item.label) === normalizeForSearch(value)
  )

  if (option) return option.label

  return normalized === "otro" ? "Otro" : value.trim()
}

function normalizeForSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es")
    .trim()
}

/**
 * Convierte lo escrito por el usuario al valor que se guarda.
 *
 * Si coincide con un tipo conocido (aunque tenga otra acentuación o sea un
 * alias) se usa ese tipo; si no coincide con ninguno se guarda `otro`.
 */
export function resolveBusinessTypeInput(
  query: string,
  fallback = ""
): string {
  const trimmed = query.trim()

  if (!trimmed) return normalizeBusinessType(fallback)

  const normalizedQuery = normalizeForSearch(trimmed)
  const exact = BUSINESS_TYPE_OPTIONS.find(
    (option) =>
      normalizeForSearch(option.label) === normalizedQuery ||
      normalizeForSearch(option.value) === normalizedQuery
  )

  if (exact) return exact.value

  const normalizedAlias = normalizeBusinessType(trimmed)
  const aliasMatch = BUSINESS_TYPE_OPTIONS.find(
    (option) =>
      option.value === normalizedAlias ||
      normalizeForSearch(option.label) === normalizeForSearch(normalizedAlias)
  )

  return aliasMatch?.value ?? "otro"
}

/**
 * Resultados ordenados para el combobox.
 *
 * Primero las coincidencias exactas, luego todos los tipos de la categoría
 * (de la coincidencia exacta o cuyo nombre coincide con la búsqueda) y al
 * final las coincidencias parciales y «Otro».
 */
export function searchBusinessTypes(query: string): BusinessTypeSection[] {
  const normalizedQuery = normalizeForSearch(query)

  if (!normalizedQuery) {
    return BUSINESS_TYPE_GROUPS.map((group, index) => ({
      key: `all-${index}`,
      label: group.label,
      items: BUSINESS_TYPE_OPTIONS.filter(
        (option) => option.group === group.label
      ),
    }))
  }

  const exact = BUSINESS_TYPE_OPTIONS.filter(
    (option) =>
      normalizeForSearch(option.label) === normalizedQuery ||
      normalizeForSearch(option.value) === normalizedQuery
  )
  const exactValues = new Set(exact.map((option) => option.value))

  const matchedGroups = new Set(
    exact.map((option) => option.group).filter(Boolean)
  )

  for (const group of BUSINESS_TYPE_GROUPS) {
    if (normalizeForSearch(group.label).includes(normalizedQuery)) {
      matchedGroups.add(group.label)
    }
  }

  const sections: BusinessTypeSection[] = []

  if (exact.length > 0) {
    sections.push({
      key: "__exact__",
      label: "Coincidencias exactas",
      items: exact,
    })
  }

  for (const group of BUSINESS_TYPE_GROUPS) {
    if (!matchedGroups.has(group.label)) continue

    const options = BUSINESS_TYPE_OPTIONS.filter(
      (option) =>
        option.group === group.label && !exactValues.has(option.value)
    )

    if (options.length > 0) {
      sections.push({
        key: `group-${group.label}`,
        label: group.label,
        items: options,
      })
    }
  }

  const alreadyShown = new Set([
    ...exactValues,
    ...BUSINESS_TYPE_OPTIONS.filter(
      (option) => matchedGroups.has(option.group) && !exactValues.has(option.value)
    ).map((option) => option.value),
  ])

  for (const group of BUSINESS_TYPE_GROUPS) {
    if (matchedGroups.has(group.label)) continue

    const options = BUSINESS_TYPE_OPTIONS.filter(
      (option) =>
        option.group === group.label &&
        !alreadyShown.has(option.value) &&
        normalizeForSearch(option.label).includes(normalizedQuery)
    )

    if (options.length > 0) {
      sections.push({
        key: `partial-${group.label}`,
        label: group.label,
        items: options,
      })
    }
  }

  if (
    OTHER_OPTION &&
    !sections.some((section) =>
      section.items.some((option) => option.value === OTHER_OPTION.value)
    )
  ) {
    sections.push({
      key: "fallback-otro",
      label: "Otros",
      items: [OTHER_OPTION],
    })
  }

  return sections
}
