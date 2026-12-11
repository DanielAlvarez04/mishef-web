export interface LoyaltyProgram {
  enabled: boolean
  earnPercent: number
  minPurchase: number
  maxRedemptionPercent: number
  expirationDays: number | null
  earnBase: "TOTAL" | "SUBTOTAL"
  terms: string | null
}

export interface LoyaltyStats {
  customers: number
  outstandingBalance: number
  totalEarned: number
  totalRedeemed: number
}

export interface LoyaltyCustomer {
  id: string
  name: string
  email: string
  phone: string | null
  balance: number
  code: string | null
  token: string | null
}

export interface CustomerLoyalty {
  program: LoyaltyProgram
  account: {
    balance: number
    balanceCents: number
    lifetimeEarned: number
    lifetimeRedeemed: number
  }
  card: { token: string; code: string }
  entries: Array<{
    id: string
    type: string
    amount: number
    balanceAfter: number
    note: string | null
    createdAt: string
    expiresAt: string | null
  }>
}
