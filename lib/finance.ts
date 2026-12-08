import {
  formatDateRangeLabel,
  isISODate,
  toISODate,
  toLocalDate,
} from "@/lib/date"

export type FinanceAccountType = "CASH" | "BANK" | "CARD" | "WALLET"

export interface FinanceAccount {
  id: string
  name: string
  type: FinanceAccountType
  branchId: string | null
  currency: string
  openingBalance: string
  isActive: boolean
}

export type FinanceCategoryGroup =
  | "REVENUE"
  | "COGS"
  | "PAYROLL"
  | "OPEX"
  | "OCCUPANCY"
  | "TAX"
  | "FINANCING"
  | "CAPEX"
  | "OTHER"

export type FinanceCostBehavior = "FIXED" | "VARIABLE" | "MIXED"

export interface FinanceCategory {
  id: string
  name: string
  group: FinanceCategoryGroup
  costBehavior: FinanceCostBehavior
  isDeductible: boolean
  defaultTaxRate: string | null
  isActive: boolean
  sortOrder: number
}

export type FinanceEntryKind = "EXPENSE" | "OTHER_INCOME"
export type FinanceEntryStatus = "DRAFT" | "CONFIRMED" | "PAID" | "VOID"

export interface FinanceEntryLine {
  id: string
  description: string
  quantity: string
  unit: string | null
  unitPrice: string
  subtotal: string
  taxRate: string | null
  tax: string
  total: string
}

export interface FinanceEntry {
  id: string
  kind: FinanceEntryKind
  direction: "IN" | "OUT"
  status: FinanceEntryStatus
  issueDate: string
  dueDate: string | null
  paidAt: string | null
  subtotal: string
  tax: string
  ieps: string
  total: string
  description: string
  reference: string | null
  customerName: string | null
  notes: string | null
  documentKey: string | null
  category: { id: string; name: string; group: FinanceCategoryGroup } | null
  account: { id: string; name: string; type: FinanceAccountType } | null
  supplier: { id: string; name: string } | null
  lines?: FinanceEntryLine[]
}

export interface FinanceSummary {
  period: { from: string; to: string }
  sales: {
    net: number
    tax: number
    gross: number
    tips: number
    orders: number
    cash: number
    terminal: number
    transfer: number
    mercadoPagoLink: number
  }
  purchases: { total: number; tax: number; count: number }
  expenses: {
    total: number
    tax: number
    cash: number
    bank: number
    byCategory: Array<{ id: string; name: string; total: number }>
  }
  cogs: {
    total: number
    incompleteLines: number
    gaps: Array<{
      itemId: string
      itemName: string
      variantId: string | null
      variantName: string | null
      quantity: number
      reason: string
      missing: Array<{
        itemId: string
        itemName: string
        variantId: string | null
        variantName: string | null
        quantity: number
        reason: string
      }>
    }>
  }
  opex: number
  payroll: number
  taxes: number
  otherIncome: number
  utility: number
  margin: number
  cash: {
    in: number
    out: number
    net: number
    sales: {
      cash: number
      terminal: number
      transfer: number
      mercadoPagoLink: number
    }
    otherIncome: number
    expenses: number
    purchases: number
  }
  iva: {
    transferred: number
    creditable: number
    purchases: number
    expenses: number
    payable: number
  }
  topSuppliers: Array<{
    id: string
    name: string
    purchases: number
    expenses: number
    total: number
  }>
}

export interface FinanceReceipt {
  id: string
  status: "UPLOADED" | "PROCESSING" | "EXTRACTED" | "FAILED"
  r2Key: string
  mimeType: string
  documentUrl: string | null
  extractedJson: unknown
  confidence: string | null
  error: string | null
  model: string | null
  createdAt: string
  extraction?: FinanceReceiptExtraction
  mapping?: FinanceReceiptMapping
}

export interface FinanceReceiptMapping {
  supplierId: string | null
  supplierName: string | null
  categoryId: string | null
  categoryName: string | null
  reason: string | null
}

export interface FinanceReceiptLine {
  description: string
  quantity?: number
  unit?: string
  unitPrice?: number
  lineTotal: number
  taxRate?: number
  tax?: number
}

export interface FinanceReceiptExtraction {
  documentType?: string
  merchantName?: string
  rfc?: string
  folio?: string
  issuedAt?: string
  issuedAtRaw?: string
  currency?: string
  lines?: FinanceReceiptLine[]
  subtotal?: number
  subtotalPrinted?: number
  discounts?: number
  tax?: number
  ivaPrinted?: number
  iepsPrinted?: number
  taxLabel?: string
  taxLines?: Array<{ label: string; amount: number }>
  total?: number
  totalPrinted?: number
  paymentMethod?: string
  confidence?: number
}

export const FINANCE_GROUP_LABELS: Record<FinanceCategoryGroup, string> = {
  REVENUE: "Ingresos",
  COGS: "Costo de venta",
  PAYROLL: "Nómina",
  OPEX: "Operación",
  OCCUPANCY: "Renta y servicios",
  TAX: "Impuestos",
  FINANCING: "Financiamiento",
  CAPEX: "Equipos",
  OTHER: "Otros",
}

export const FINANCE_ACCOUNT_LABELS: Record<FinanceAccountType, string> = {
  CASH: "Caja",
  BANK: "Banco",
  CARD: "Tarjeta",
  WALLET: "Monedero",
}

export const FINANCE_STATUS_LABELS: Record<FinanceEntryStatus, string> = {
  DRAFT: "Borrador",
  CONFIRMED: "Confirmado",
  PAID: "Pagado",
  VOID: "Anulado",
}

export function financeStatusVariant(
  status: FinanceEntryStatus
): "default" | "secondary" | "success" | "destructive" {
  if (status === "PAID" || status === "CONFIRMED") return "success"
  if (status === "VOID") return "destructive"
  return "secondary"
}

export function canManageFinance(roles: readonly string[]): boolean {
  return roles.some((role) =>
    ["ADMIN", "SUPERVISOR", "CASHIER"].includes(role)
  )
}

export function canApproveFinance(roles: readonly string[]): boolean {
  return roles.some((role) => ["ADMIN", "SUPERVISOR"].includes(role))
}

/**
 * P&L, IVA y gasto por proveedor. El cajero opera movimientos y caja, pero no
 * ve utilidad ni reportes fiscales.
 */
export function canViewFinanceReports(roles: readonly string[]): boolean {
  return roles.some((role) =>
    ["ADMIN", "SUPERVISOR", "INVENTORY_MANAGER"].includes(role)
  )
}

export function canReadFinance(roles: readonly string[]): boolean {
  return roles.some((role) =>
    ["ADMIN", "SUPERVISOR", "CASHIER", "INVENTORY_MANAGER"].includes(role)
  )
}

/** Periodo por rango explícito, días o mes actual, en fechas YYYY-MM-DD. */
export function financeRange(params: {
  days?: string
  month?: string
  from?: string
  to?: string
}): { from: string; to: string; label: string } {
  const now = new Date()

  if (
    isISODate(params.from) &&
    isISODate(params.to) &&
    params.from &&
    params.to
  ) {
    const fromDate = toLocalDate(params.from)
    const toDate = toLocalDate(params.to)

    if (
      fromDate &&
      toDate &&
      fromDate <= toDate &&
      toISODate(fromDate) === params.from &&
      toISODate(toDate) === params.to
    ) {
      return {
        from: params.from,
        to: params.to,
        label: formatDateRangeLabel(fromDate, toDate),
      }
    }
  }

  const month = params.month === "1" || !params.days
  const days = Number(params.days ?? 30)

  if (month) {
    const from = new Date(now.getFullYear(), now.getMonth(), 1)
    return {
      from: formatDate(from),
      to: formatDate(now),
      label: "Mes actual",
    }
  }

  const safeDays = [7, 30, 90].includes(days) ? days : 30
  const from = new Date(now)
  from.setDate(from.getDate() - (safeDays - 1))

  return {
    from: formatDate(from),
    to: formatDate(now),
    label: `${safeDays} días`,
  }
}

function formatDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}
