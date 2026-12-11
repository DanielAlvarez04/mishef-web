"use server"

import { mutateApi } from "@/lib/server-api"
import type { CustomerDetail } from "@/lib/customers"

export async function updateCustomerAction(
  id: string,
  input: {
    name?: string
    phone?: string | null
    birthday?: string | null
    marketingOptIn?: boolean
    status?: "ACTIVE" | "BLOCKED"
  }
) {
  return mutateApi<CustomerDetail>(`/customers/${id}`, "PATCH", input, [
    "/customers",
    `/customers/${id}`,
  ])
}

/**
 * Anonimiza la identidad del comensal (derecho de cancelación o retención).
 * La API exige `customers:manage` y bloquea la acción si hay cashback.
 */
export async function anonymizeCustomerAction(id: string) {
  return mutateApi<CustomerDetail>(`/customers/${id}/anonymize`, "POST", undefined, [
    "/customers",
    `/customers/${id}`,
  ])
}
