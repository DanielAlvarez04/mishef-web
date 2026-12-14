export interface PublicMenuItem {
  id: string
  /** Presentación concreta; `null`/ausente = artículo sin presentaciones. */
  variantId?: string | null
  name: string
  description: string | null
  price: number
  originalPrice?: number
  discountPercent?: number | null
  offerLabel?: string | null
  imageUrl: string | null
  isSoldOut: boolean
  isCombo: boolean
  allergens: string[]
  prepMinutes: number | null
  hasOptions: boolean
}

export interface PublicMenuGroup {
  name: string
  items: PublicMenuItem[]
}

export interface PublicMenu {
  id: string
  name: string
  description: string | null
  groups: PublicMenuGroup[]
}

export interface PublicMenuSettings {
  enabled: boolean
  orderingEnabled: boolean
  tableOrderingEnabled: boolean
  pickupEnabled: boolean
  deliveryEnabled: boolean
  deliveryFee: number
  minOrder: number
  pickupInstructions: string | null
  deliveryInstructions: string | null
  registrationEnabled: boolean
  guestCheckout: boolean
  welcomeMessage: string | null
  footerMessage: string | null
  showAddress: boolean
  bannerUrl: string | null
  transferEnabled: boolean
  transferClabe: string | null
  transferBank: string | null
  transferAccountHolder: string | null
  transferInstructions: string | null
}

export interface PublicMenuOrganization {
  id: string
  name: string
  slug: string
  brandColor: string | null
  logoUrl: string | null
  address: string | null
  currency: string
  pricesIncludeTax: boolean
}

export interface PublicMenuResponse {
  organization: PublicMenuOrganization
  settings: PublicMenuSettings
  menus: PublicMenu[]
  featured: PublicMenuItem[]
  offers: PublicMenuItem[]
  onlinePaymentEnabled: boolean
  menuAvailableNow: boolean
  branches: Array<{ id: string; name: string; address: string | null }>
  message?: string
  branch?: {
    id: string
    name: string
    address: string | null
  } | null
}

export interface PublicMenuItemDetail {
  id: string
  name: string
  description: string | null
  price: number
  originalPrice?: number
  discountPercent?: number | null
  offerLabel?: string | null
  imageUrl: string | null
  isSoldOut: boolean
  isCombo: boolean
  allergens: string[]
  prepMinutes: number | null
  variants: Array<{
    id: string
    name: string
    priceAdjust: number
    isPrimary: boolean
    description: string | null
    prepMinutes: number | null
    imageUrl: string | null
  }>
  extras: Array<{ id: string; name: string; price: number }>
  optionGroups: Array<{
    id: string
    name: string
    description: string | null
    isRequired: boolean
    selection: "SINGLE" | "MULTIPLE"
    minSelect: number
    maxSelect: number | null
    values: Array<{
      id: string
      name: string
      priceDelta: number
      isDefault: boolean
    }>
  }>
  suggestions: PublicMenuItem[]
}

export interface PublicMenuItemResponse {
  organization: PublicMenuOrganization
  settings: PublicMenuSettings
  item: PublicMenuItemDetail
}

const API =
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:3001/v1"

/** Carga el menú público por slug o por dominio verificado. */
export async function fetchPublicMenu(params: {
  slug?: string | null
  host?: string | null
  branch?: string | null
}): Promise<PublicMenuResponse | null> {
  const query = new URLSearchParams()
  if (params.slug) query.set("slug", params.slug)
  else if (params.host) query.set("host", params.host)
  else return null
  if (params.branch) query.set("branch", params.branch)

  try {
    const response = await fetch(`${API}/public/menu?${query.toString()}`, {
      cache: "no-store",
    })

    if (!response.ok) return null

    return (await response.json()) as PublicMenuResponse
  } catch {
    return null
  }
}

/** Detalle pedible de un artículo (variantes, opciones y extras). */
export async function fetchPublicMenuItem(params: {
  slug?: string | null
  host?: string | null
  itemId: string
}): Promise<PublicMenuItemDetail | null> {
  const query = new URLSearchParams()
  if (params.slug) query.set("slug", params.slug)
  else if (params.host) query.set("host", params.host)
  else return null

  try {
    const response = await fetch(
      `${API}/public/menu/items/${encodeURIComponent(params.itemId)}?${query.toString()}`,
      { cache: "no-store" }
    )

    if (!response.ok) return null

    const data = (await response.json()) as PublicMenuItemResponse
    return data.item
  } catch {
    return null
  }
}

/** Contexto público de una mesa por su token QR. */
export async function fetchPublicTable(token: string) {
  try {
    const response = await fetch(
      `${API}/public/table/${encodeURIComponent(token)}`,
      { cache: "no-store" }
    )
    if (!response.ok) return null
    return (await response.json()) as {
      organization: PublicMenuOrganization
      settings: PublicMenuSettings
      table: { id: string; number: string; seats: number }
      branch: { id: string; name: string; address: string | null } | null
    }
  } catch {
    return null
  }
}
