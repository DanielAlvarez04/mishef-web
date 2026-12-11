export interface CustomerListItem {
  id: string
  email: string
  name: string
  phone: string | null
  birthday: string | null
  status: "ACTIVE" | "BLOCKED"
  emailVerified: boolean
  marketingOptIn: boolean
  createdAt: string
  lastLoginAt: string | null
  anonymizedAt: string | null
  ordersCount: number
  lastOrder: { total: string; closedAt: string | null } | null
  loyaltyBalance: number
}

export interface CustomerDetail {
  id: string
  email: string
  name: string
  phone: string | null
  birthday: string | null
  status: "ACTIVE" | "BLOCKED"
  emailVerified: boolean
  marketingOptIn: boolean
  consentAt: string | null
  createdAt: string
  lastLoginAt: string | null
  anonymizedAt: string | null
  loyaltyBalance: number
  orders: Array<{
    id: string
    ticketUid: string | null
    status: string
    total: string
    createdAt: string
    closedAt: string | null
  }>
}

export interface CustomerStats {
  total: number
  active: number
  createdLast30: number
  withOrders: number
}
