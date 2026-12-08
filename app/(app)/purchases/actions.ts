"use server"

import { mutateApi, readApi, type ActionResult } from "@/lib/server-api"
import type { UnitCode } from "@/lib/catalog"
import type {
  PurchaseDetail,
  PurchaseIngredient,
  PurchaseItem,
  PurchaseListItem,
  Supplier,
} from "@/lib/purchases"

export interface TicketInput {
  documentKey: string
  documentMime?: string
  supplierId?: string
  purchasedAt?: string
  total?: number
}

export interface PresignedTicket {
  key: string
  contentType: string
  uploadUrl: string
}

/** Firma la subida directa de la foto del ticket a R2. */
export async function presignTicket(
  contentType: string,
  size: number
): Promise<ActionResult<PresignedTicket>> {
  return mutateApi("/purchases/tickets/presign", "POST", { contentType, size }, [])
}

/** Crea la compra con la foto y la deja lista para extraer. */
export async function createTicket(
  input: TicketInput
): Promise<ActionResult<{ id: string }>> {
  return mutateApi("/purchases/tickets", "POST", input, ["/purchases"])
}

/** Tickets recientes para la pestaña de pruebas de /inventory. */
export async function getRecentTickets(): Promise<
  ActionResult<PurchaseListItem[]>
> {
  return readApi("/purchases")
}

export async function getPurchase(
  id: string
): Promise<ActionResult<PurchaseDetail>> {
  return readApi(`/purchases/${id}`)
}

export async function getPurchaseSuppliers(): Promise<
  ActionResult<Supplier[]>
> {
  return readApi("/suppliers")
}

/** Extrae las líneas del ticket con el modelo de visión. */
export async function extractTicket(
  id: string
): Promise<ActionResult<PurchaseDetail>> {
  return mutateApi(`/purchases/${id}/extract`, "POST", {}, [
    "/purchases",
    `/purchases/${id}`,
  ])
}

export interface PurchaseItemInput {
  id?: string
  rawDescription: string
  ingredientId?: string | null
  quantity: number
  unit: UnitCode
  sourceQuantity?: number
  sourceUnit?: UnitCode
  aliasQuantity?: number
  aliasUnit?: UnitCode
  unitCostGross: number
  lineTotalGross: number
  confidence?: number
  mappingSource?: string
}

export interface ReviewInput {
  supplierId?: string | null
  folio?: string | null
  purchasedAt?: string
  total?: number
  notes?: string | null
  items?: PurchaseItemInput[]
}

export interface CreatePurchaseInput {
  supplierId?: string | null
  folio?: string | null
  purchasedAt: string
  subtotal?: number
  tax?: number
  total: number
  notes?: string | null
  items: PurchaseItemInput[]
}

/** Compra manual: se crea en revisión y se aprueba desde el detalle. */
export async function createPurchase(
  input: CreatePurchaseInput
): Promise<ActionResult<PurchaseDetail>> {
  return mutateApi("/purchases", "POST", input, ["/purchases", "/finance"])
}

/** Insumos activos para mapear una compra (purchases:read). */
export async function getPurchaseIngredients(): Promise<
  ActionResult<PurchaseIngredient[]>
> {
  return readApi("/purchases/ingredients")
}

/** Crea un insumo mínimo desde la revisión de compras (purchases:manage). */
export async function createPurchaseIngredient(input: {
  name: string
  displayUnit: UnitCode
  unitCost?: number
  currentStock?: number
}): Promise<ActionResult<PurchaseIngredient>> {
  return mutateApi("/purchases/ingredients", "POST", input, [
    "/purchases",
    "/inventory",
  ])
}

/** Guarda la revisión parcial (solo los campos que cambiaron). */
export async function reviewPurchase(
  id: string,
  input: ReviewInput
): Promise<ActionResult<PurchaseDetail>> {
  return mutateApi(`/purchases/${id}`, "PATCH", input, [
    "/purchases",
    `/purchases/${id}`,
  ])
}

/** Aprueba el ticket: guarda la revisión y crea un movimiento por línea. */
export async function approvePurchase(
  id: string,
  input: ReviewInput = {}
): Promise<ActionResult<PurchaseDetail>> {
  return mutateApi(`/purchases/${id}/approve`, "POST", input, [
    "/purchases",
    `/purchases/${id}`,
    "/inventory",
  ])
}

/** Rechaza el ticket con un motivo opcional. */
export async function rejectPurchase(
  id: string,
  reason?: string
): Promise<ActionResult<PurchaseDetail>> {
  return mutateApi(`/purchases/${id}/reject`, "POST", { reason }, [
    "/purchases",
    `/purchases/${id}`,
  ])
}

export type { PurchaseItem }
