"use server"

import { mutateApi, readApi, type ActionResult } from "@/lib/server-api"
import type {
  OrderGroupSummary,
  PaymentMethod,
  TipSource,
} from "@/lib/orders"

const GROUP_PATHS: string[] = []

/** Junta mesas. Crea el grupo inmediatamente, aunque no exista una cuenta. */
export async function joinOrderGroup(
  tableIds: string[],
  orderId?: string
): Promise<ActionResult<OrderGroupSummary | null>> {
  return mutateApi<OrderGroupSummary | null>(
    "/order-groups/join",
    "POST",
    { tableIds, orderId },
    GROUP_PATHS
  )
}

/** Agrega mesas a un grupo existente. */
export async function addOrderGroupTables(
  groupId: string,
  tableIds: string[]
): Promise<ActionResult<OrderGroupSummary>> {
  return mutateApi<OrderGroupSummary>(
    `/order-groups/${groupId}/tables`,
    "POST",
    { tableIds },
    GROUP_PATHS
  )
}

/** Quita una mesa del grupo sin tocar su cuenta. */
export async function removeOrderGroupTable(
  groupId: string,
  tableId: string
): Promise<ActionResult<OrderGroupSummary | { id: string; status: string; closed: true }>> {
  return mutateApi(
    `/order-groups/${groupId}/tables/${tableId}`,
    "DELETE",
    undefined,
    GROUP_PATHS
  )
}

export async function getOrderGroup(
  groupId: string
): Promise<ActionResult<OrderGroupSummary>> {
  return readApi<OrderGroupSummary>(`/order-groups/${groupId}`)
}

export async function getOrderGroupChargeSummary(
  groupId: string
): Promise<ActionResult<OrderGroupSummary>> {
  return readApi<OrderGroupSummary>(
    `/order-groups/${groupId}/charge-summary`
  )
}

export interface OrderGroupSplitSummary {
  id: string
  label: string | null
  mode: "BY_GUEST" | "EQUAL"
  status: string
  orderId: string | null
  guestId: string | null
  guestName: string | null
  tableNumber: string | null
  expectedAmount: number
  paidAmount: number
  pendingAmount: number
  remainingAmount: number
  sortOrder: number
}

export async function getOrderGroupSplits(
  groupId: string
): Promise<ActionResult<OrderGroupSplitSummary[]>> {
  return readApi<OrderGroupSplitSummary[]>(
    `/order-groups/${groupId}/splits`
  )
}

export async function createOrderGroupSplits(
  groupId: string,
  input: { mode: "BY_GUEST" | "EQUAL"; parts?: number }
): Promise<ActionResult<OrderGroupSplitSummary[]>> {
  return mutateApi<OrderGroupSplitSummary[]>(
    `/order-groups/${groupId}/splits`,
    "POST",
    { ...input, replace: true },
    GROUP_PATHS
  )
}

export async function cancelOrderGroupSplits(
  groupId: string
): Promise<ActionResult<{ ok: boolean }>> {
  return mutateApi<{ ok: boolean }>(
    `/order-groups/${groupId}/splits`,
    "DELETE",
    undefined,
    GROUP_PATHS
  )
}

export interface GroupPaymentInput {
  method: PaymentMethod
  amount?: number
  groupSplitId?: string
  tipAmount?: number
  tipPercent?: number | null
  tipSource?: TipSource
  tipBaseAmount?: number | null
  tipRecipientId?: string
  cashReceived?: number
  changeGiven?: number
  reference?: string
  confirm?: boolean
  idempotencyKey?: string
}

export interface PaymentBatchSummary {
  id: string
  groupId: string
  groupSplitId: string | null
  method: PaymentMethod
  amount: string
  tipAmount: string
  status: string
  providerOrderId: string | null
  providerPreferenceId: string | null
  providerCheckoutUrl: string | null
  providerStatus: string | null
  providerStatusDetail: string | null
  expiresAt: string | null
  payments: Array<{
    id: string
    orderId: string
    amount: string
    tipAmount: string
    status: string
    order: {
      id: string
      tableNumber: string | null
      status: string
      total: string
    }
  }>
}

/** Cobra “Todo junto” el saldo completo del grupo. */
export async function registerGroupPayment(
  groupId: string,
  input: GroupPaymentInput
): Promise<ActionResult<PaymentBatchSummary>> {
  return mutateApi<PaymentBatchSummary>(
    `/order-groups/${groupId}/payments`,
    "POST",
    input,
    GROUP_PATHS
  )
}

export async function getPaymentBatch(
  batchId: string
): Promise<ActionResult<PaymentBatchSummary>> {
  return readApi<PaymentBatchSummary>(`/payment-batches/${batchId}`)
}

export async function confirmPaymentBatch(
  batchId: string
): Promise<ActionResult<PaymentBatchSummary>> {
  return mutateApi<PaymentBatchSummary>(
    `/payment-batches/${batchId}/confirm`,
    "POST",
    undefined,
    GROUP_PATHS
  )
}

export async function cancelPaymentBatch(
  batchId: string,
  reason?: string
): Promise<ActionResult<PaymentBatchSummary>> {
  return mutateApi<PaymentBatchSummary>(
    `/payment-batches/${batchId}/cancel`,
    "POST",
    { reason },
    GROUP_PATHS
  )
}

/** Reembolsa un cobro conjunto confirmado (solo ADMIN). */
export async function refundPaymentBatch(
  batchId: string,
  reason?: string
): Promise<ActionResult<PaymentBatchSummary>> {
  return mutateApi<PaymentBatchSummary>(
    `/payment-batches/${batchId}/refund`,
    "POST",
    { reason },
    GROUP_PATHS
  )
}

export interface GroupPointChargeInput {
  amount: number
  groupSplitId?: string
  terminalId?: string
  idempotencyKey?: string
}

export async function createGroupPointCharge(
  groupId: string,
  input: GroupPointChargeInput
): Promise<ActionResult<PaymentBatchSummary>> {
  return mutateApi<PaymentBatchSummary>(
    `/order-groups/${groupId}/payments/point`,
    "POST",
    input,
    GROUP_PATHS
  )
}

export async function syncGroupPointCharge(
  batchId: string
): Promise<ActionResult<PaymentBatchSummary>> {
  return mutateApi<PaymentBatchSummary>(
    `/payment-batches/${batchId}/sync-point`,
    "POST",
    undefined,
    GROUP_PATHS
  )
}

export async function cancelGroupPointCharge(
  batchId: string
): Promise<ActionResult<PaymentBatchSummary>> {
  return mutateApi<PaymentBatchSummary>(
    `/payment-batches/${batchId}/cancel-point`,
    "POST",
    undefined,
    GROUP_PATHS
  )
}

export interface GroupLinkInput {
  amount: number
  groupSplitId?: string
  tipAmount?: number
  tipPercent?: number | null
  tipSource?: TipSource
  tipBaseAmount?: number | null
  idempotencyKey?: string
}

export async function createGroupLink(
  groupId: string,
  input: GroupLinkInput
): Promise<ActionResult<PaymentBatchSummary>> {
  return mutateApi<PaymentBatchSummary>(
    `/order-groups/${groupId}/payments/link`,
    "POST",
    input,
    GROUP_PATHS
  )
}

export async function syncGroupLink(
  batchId: string
): Promise<ActionResult<PaymentBatchSummary>> {
  return mutateApi<PaymentBatchSummary>(
    `/payment-batches/${batchId}/sync-link`,
    "POST",
    undefined,
    GROUP_PATHS
  )
}

export async function cancelGroupLink(
  batchId: string
): Promise<ActionResult<PaymentBatchSummary>> {
  return mutateApi<PaymentBatchSummary>(
    `/payment-batches/${batchId}/cancel-link`,
    "POST",
    undefined,
    GROUP_PATHS
  )
}
