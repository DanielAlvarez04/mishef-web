"use server"

import { mutateApi, type ActionResult } from "@/lib/server-api"
import type {
  FinanceAiConfig,
  FinanceCategory,
  FinanceEntry,
  FinanceReceipt,
} from "@/lib/finance"

function text(form: FormData, name: string): string | null {
  const value = form.get(name)
  return typeof value === "string" && value.trim() ? value.trim() : null
}

function number(form: FormData, name: string): number | undefined {
  const value = text(form, name)
  if (!value) return undefined

  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

export interface PresignedFinanceReceipt {
  key: string
  contentType: string
  uploadUrl: string
}

export async function presignFinanceReceipt(
  contentType: string,
  size: number
): Promise<ActionResult<PresignedFinanceReceipt>> {
  return mutateApi(
    "/finance/receipts/presign",
    "POST",
    { contentType, size },
    []
  )
}

export async function createFinanceReceipt(input: {
  documentKey: string
  mimeType: string
}): Promise<ActionResult<FinanceReceipt>> {
  return mutateApi("/finance/receipts", "POST", input, [])
}

export async function extractFinanceReceipt(
  id: string
): Promise<ActionResult<FinanceReceipt>> {
  return mutateApi(`/finance/receipts/${id}/extract`, "POST", {}, [])
}

export async function approveFinanceReceipt(
  id: string,
  form: FormData
): Promise<ActionResult<FinanceEntry>> {
  const kind = text(form, "kind") === "OTHER_INCOME" ? "OTHER_INCOME" : "EXPENSE"
  const issueDate = text(form, "issueDate")
  const description = text(form, "description")
  const total = number(form, "total")

  if (!issueDate || !description || total === undefined) {
    return {
      ok: false,
      message: "Completa la fecha, la descripción y el total.",
    }
  }

  return mutateApi(
    `/finance/receipts/${id}/approve`,
    "POST",
    {
      kind,
      issueDate,
      description,
      total,
      tax: number(form, "tax") ?? 0,
      subtotal: number(form, "subtotal"),
      categoryId: text(form, "categoryId"),
      accountId: text(form, "accountId"),
      supplierId: text(form, "supplierId"),
      customerName: text(form, "customerName"),
      reference: text(form, "reference"),
      notes: text(form, "notes"),
      cfdiUuid: text(form, "cfdiUuid"),
      rfc: text(form, "rfc"),
    },
    ["/finance"]
  )
}

export async function createFinanceEntry(
  form: FormData
): Promise<ActionResult<FinanceEntry>> {
  const kind = text(form, "kind") === "OTHER_INCOME" ? "OTHER_INCOME" : "EXPENSE"
  const issueDate = text(form, "issueDate")
  const description = text(form, "description")
  const total = number(form, "total")

  if (!issueDate || !description || total === undefined) {
    return {
      ok: false,
      message: "Completa la fecha, la descripción y el total.",
    }
  }

  return mutateApi(
    "/finance/entries",
    "POST",
    {
      kind,
      issueDate,
      description,
      total,
      tax: number(form, "tax") ?? 0,
      subtotal: number(form, "subtotal"),
      categoryId: text(form, "categoryId"),
      accountId: text(form, "accountId"),
      supplierId: text(form, "supplierId"),
      customerName: text(form, "customerName"),
      reference: text(form, "reference"),
      notes: text(form, "notes"),
      cfdiUuid: text(form, "cfdiUuid"),
      rfc: text(form, "rfc"),
      status: "CONFIRMED",
    },
    ["/finance"]
  )
}

export async function updateFinanceEntry(
  id: string,
  form: FormData
): Promise<ActionResult<FinanceEntry>> {
  return mutateApi(
    `/finance/entries/${id}`,
    "PATCH",
    {
      issueDate: text(form, "issueDate") ?? undefined,
      description: text(form, "description") ?? undefined,
      total: number(form, "total"),
      tax: number(form, "tax"),
      categoryId: text(form, "categoryId"),
      accountId: text(form, "accountId"),
      supplierId: text(form, "supplierId"),
      customerName: text(form, "customerName"),
      reference: text(form, "reference"),
      notes: text(form, "notes"),
    },
    ["/finance"]
  )
}

/** Actualización parcial real: solo los campos que cambiaron. */
export async function updateFinanceEntryPartial(
  id: string,
  input: Record<string, unknown>
): Promise<ActionResult<FinanceEntry>> {
  return mutateApi(`/finance/entries/${id}`, "PATCH", input, ["/finance"])
}

export async function voidFinanceEntry(
  id: string
): Promise<ActionResult<FinanceEntry>> {
  return mutateApi(`/finance/entries/${id}/void`, "POST", {}, ["/finance"])
}

export async function confirmFinanceEntry(
  id: string
): Promise<ActionResult<FinanceEntry>> {
  return mutateApi(`/finance/entries/${id}/confirm`, "POST", {}, ["/finance"])
}

export async function createFinanceTransfer(
  form: FormData
): Promise<ActionResult<unknown>> {
  const fromAccountId = text(form, "fromAccountId")
  const toAccountId = text(form, "toAccountId")
  const amount = number(form, "amount")

  if (!fromAccountId || !toAccountId || !amount || amount <= 0) {
    return { ok: false, message: "Completa las cuentas y un monto mayor a 0." }
  }

  return mutateApi(
    "/finance/transfers",
    "POST",
    {
      fromAccountId,
      toAccountId,
      amount,
      fee: number(form, "fee") ?? 0,
      reference: text(form, "reference"),
      occurredAt: text(form, "occurredAt") ?? undefined,
    },
    ["/finance"]
  )
}

export async function createFinanceAccount(
  form: FormData
): Promise<ActionResult<unknown>> {
  const name = text(form, "name")
  const type = text(form, "type")

  if (!name || !type) {
    return { ok: false, message: "Escribe el nombre y el tipo de cuenta." }
  }

  return mutateApi(
    "/finance/accounts",
    "POST",
    {
      name,
      type,
      openingBalance: number(form, "openingBalance") ?? 0,
    },
    ["/finance"]
  )
}

export async function createFinanceCategory(
  form: FormData
): Promise<ActionResult<FinanceCategory>> {
  const name = text(form, "name")
  const group = text(form, "group")

  if (!name || !group) {
    return { ok: false, message: "Escribe el nombre y el grupo." }
  }

  return mutateApi(
    "/finance/categories",
    "POST",
    {
      name,
      group,
      costBehavior: text(form, "costBehavior") ?? "VARIABLE",
      isDeductible: form.get("isDeductible") === "on",
    },
    ["/finance"]
  )
}

export async function saveFinanceAiConfig(
  form: FormData
): Promise<ActionResult<FinanceAiConfig>> {
  const provider = text(form, "provider")
  const baseUrl = text(form, "baseUrl")
  const model = text(form, "model")
  const visionModel = text(form, "visionModel")
  const pdfModel = text(form, "pdfModel")
  const apiKey = text(form, "apiKey")
  const monthly = text(form, "monthlyTokenLimit")

  return mutateApi(
    "/finance/ai-config",
    "PATCH",
    {
      ...(provider ? { provider } : {}),
      ...(baseUrl ? { baseUrl } : {}),
      ...(model ? { model } : {}),
      ...(visionModel ? { visionModel } : {}),
      ...(pdfModel ? { pdfModel } : {}),
      ...(monthly ? { monthlyTokenLimit: Number(monthly) } : {}),
      isEnabled: form.get("isEnabled") === "on",
      ...(apiKey ? { apiKey } : {}),
      ...(form.get("clearApiKey") === "on" ? { clearApiKey: true } : {}),
    },
    ["/finance"]
  )
}
