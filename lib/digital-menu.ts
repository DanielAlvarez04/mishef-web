export interface DigitalMenuSettings {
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
}

export interface DigitalMenuRow {
  id: string
  name: string
  description: string | null
  isActive: boolean
  isPublic: boolean
  isGlobal: boolean
  isAvailableNow: boolean
  items: number
}

export interface DigitalMenuTable {
  id: string
  number: string
  branchId: string
  branchName: string
  isActive: boolean
  qrEnabled: boolean
  qrToken: string | null
  path: string | null
}

export interface DigitalMenuOverview {
  settings: DigitalMenuSettings
  menus: DigitalMenuRow[]
  tables: DigitalMenuTable[]
}

export interface PublicMenuPayload {
  organization: {
    name: string
    slug: string
    brandColor: string | null
    logoUrl: string | null
    address: string | null
    currency: string
    pricesIncludeTax: boolean
  }
  settings: DigitalMenuSettings
  menus: Array<{
    id: string
    name: string
    description: string | null
    groups: Array<{
      name: string
      items: Array<{
        id: string
        name: string
        description: string | null
        price: number
        imageUrl: string | null
        isSoldOut: boolean
      }>
    }>
  }>
  message?: string
}
