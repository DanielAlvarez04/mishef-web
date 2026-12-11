import { cache } from "react"
import { redirect } from "next/navigation"

import { apiFetch } from "./api"

export interface CustomerSession {
  id: string
  organizationId: string
  email: string
  name: string
  phone: string | null
  birthday: string | null
  emailVerified: boolean
  marketingOptIn: boolean
  status: "ACTIVE" | "BLOCKED"
  createdAt: string
  lastLoginAt: string | null
  organization?: {
    id: string
    name: string
    slug: string
    brandColor: string | null
    logoUrl: string | null
    currency: string
  }
}

export const getCurrentCustomer = cache(
  async (): Promise<CustomerSession | null> => {
    try {
      const response = await apiFetch("/public/customer/me")
      if (!response.ok) return null
      return (await response.json()) as CustomerSession
    } catch {
      return null
    }
  }
)

export async function requireCustomer(): Promise<CustomerSession> {
  const customer = await getCurrentCustomer()
  if (!customer) redirect("/mi/login")
  return customer
}
