"use server"

import { mutateApi, readApi } from "@/lib/server-api"

export interface PendingRoundItem {
  id: string
  name: string
  variant: string | null
  quantity: number
  notes: string | null
  guestName: string | null
  total: number
}

export interface PendingRound {
  id: string
  orderId: string
  tableNumber: string | null
  customerName: string | null
  customerPhone: string | null
  channel: string
  isTakeaway: boolean
  deliveryAddress: string | null
  total: number
  createdAt: string
  estimatedMinutes: number | null
  items: PendingRoundItem[]
}

export async function listPendingConfirmations() {
  return readApi<PendingRound[]>("/orders/pending-confirmations")
}

export async function confirmPendingRound(orderId: string, roundId: string) {
  return mutateApi<{ id: string; status: string }>(
    `/orders/${orderId}/rounds/${roundId}/confirm`,
    "POST",
    undefined,
    ["/pos", "/kitchen"]
  )
}

export async function rejectPendingRound(
  orderId: string,
  roundId: string,
  reason: string
) {
  return mutateApi<{ id: string; status: string }>(
    `/orders/${orderId}/rounds/${roundId}/reject`,
    "POST",
    { reason },
    ["/pos", "/kitchen"]
  )
}
