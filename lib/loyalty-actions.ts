"use server"

import { mutateApi, readApi } from "@/lib/server-api"
import type {
  CustomerLoyalty,
  LoyaltyCustomer,
  LoyaltyProgram,
  LoyaltyStats,
} from "@/lib/loyalty"

const PATHS = ["/loyalty"]

export async function getLoyaltyProgram() {
  return readApi<LoyaltyProgram>("/loyalty/program")
}

export async function getLoyaltyStats() {
  return readApi<LoyaltyStats>("/loyalty/stats")
}

export async function updateLoyaltyProgram(input: Partial<LoyaltyProgram>) {
  return mutateApi<LoyaltyProgram>("/loyalty/program", "PATCH", input, PATHS)
}

export async function lookupLoyaltyCustomer(query: string) {
  return readApi<LoyaltyCustomer | null>(
    `/loyalty/lookup?query=${encodeURIComponent(query)}`
  )
}

export async function redeemLoyalty(orderId: string, amount: number) {
  return mutateApi<{ paymentId: string; amount: number; balance: number }>(
    `/loyalty/orders/${orderId}/redeem`,
    "POST",
    { amount },
    ["/pos", "/loyalty", "/customers"]
  )
}

export async function undoLoyaltyRedemption(orderId: string) {
  return mutateApi<{ ok: boolean; balance: number }>(
    `/loyalty/orders/${orderId}/redeem`,
    "DELETE",
    undefined,
    ["/pos", "/loyalty", "/customers"]
  )
}

export async function adjustLoyalty(
  customerId: string,
  amount: number,
  note: string
) {
  return mutateApi<{ balance: number }>(
    `/loyalty/customers/${customerId}/adjust`,
    "POST",
    { amount, note },
    ["/loyalty", `/customers/${customerId}`]
  )
}

export async function getCustomerLoyalty() {
  return readApi<CustomerLoyalty>("/public/customer/loyalty")
}
