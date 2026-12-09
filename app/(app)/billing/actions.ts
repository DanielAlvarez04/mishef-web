"use server"

import { mutateApi, readApi, type ActionResult } from "@/lib/server-api"
import type {
  BillingInterval,
  EntitlementQuote,
  Plan,
  PurchaseCheckout,
  Subscription,
  SubscriptionPayment,
  SubscriptionPurchase,
  UpgradeQuote,
} from "@/lib/billing"

const PATHS = ["/billing", "/dashboard", "/settings", "/plans", "/subscriptions"]

export async function getBillingPlans(): Promise<ActionResult<Plan[]>> {
  return readApi<Plan[]>("/billing/plans")
}

export async function getBillingSubscription(): Promise<ActionResult<Subscription>> {
  return readApi<Subscription>("/billing/subscription")
}

export async function getUpgradeQuote(
  planCode: string,
  interval: BillingInterval
): Promise<ActionResult<UpgradeQuote>> {
  return readApi<UpgradeQuote>(
    `/billing/quote?planCode=${encodeURIComponent(planCode)}&interval=${interval}`
  )
}

export async function subscribePlan(input: {
  planCode: string
  interval: BillingInterval
  payerEmail: string
}): Promise<
  ActionResult<{
    initPoint: string
    preapprovalId: string
    quote: UpgradeQuote
  }>
> {
  return mutateApi("/billing/subscribe", "POST", input, PATHS)
}

export async function changePlan(input: {
  planCode: string
  interval: BillingInterval
}): Promise<
  ActionResult<{
    initPoint: string | null
    preapprovalId: string | null
    quote: UpgradeQuote
    applied: boolean
    purchaseId: string
  }>
> {
  return mutateApi("/billing/change-plan", "POST", input, PATHS)
}

/** Cotiza una sucursal adicional con el plan y la cantidad que corresponden. */
export async function getBranchQuote(
  interval?: BillingInterval
): Promise<ActionResult<EntitlementQuote>> {
  const query = interval ? `?interval=${interval}` : ""
  return readApi(`/billing/branch-quote${query}`)
}

/** Crea el pago combinado de plan + sucursal. */
export async function startBranchCheckout(input: {
  interval?: BillingInterval
  payerEmail?: string
}): Promise<ActionResult<PurchaseCheckout>> {
  return mutateApi("/billing/branch-checkout", "POST", input, PATHS)
}

export async function getPurchase(
  id: string
): Promise<ActionResult<SubscriptionPurchase>> {
  return readApi(`/billing/purchases/${id}`)
}

/** Recupera el pago si el webhook de Mercado Pago llega tarde. */
export async function confirmPurchase(
  id: string,
  paymentId?: string
): Promise<ActionResult<SubscriptionPurchase>> {
  return mutateApi(`/billing/purchases/${id}/confirm`, "POST", { paymentId }, PATHS)
}

export async function cancelPurchase(
  id: string
): Promise<ActionResult<SubscriptionPurchase>> {
  return mutateApi(`/billing/purchases/${id}/cancel`, "POST", {}, PATHS)
}

export async function cancelSubscription(): Promise<ActionResult<Subscription>> {
  return mutateApi<Subscription>("/billing/cancel", "POST", undefined, PATHS)
}

export async function pauseSubscription(): Promise<ActionResult<Subscription>> {
  return mutateApi<Subscription>("/billing/pause", "POST", undefined, PATHS)
}

export async function resumeSubscription(): Promise<ActionResult<Subscription>> {
  return mutateApi<Subscription>("/billing/resume", "POST", undefined, PATHS)
}

export async function syncSubscription(): Promise<ActionResult<Subscription>> {
  return mutateApi<Subscription>("/billing/sync", "POST", undefined, PATHS)
}

export async function getSubscriptionPayments(): Promise<
  ActionResult<SubscriptionPayment[]>
> {
  return readApi<SubscriptionPayment[]>("/billing/payments")
}
