/** Tipos de la caja (turnos, movimientos y reportes) de la API. */

import type { CashMode } from "./branches"
import type { Payment, PaymentMethod, PaymentStatus } from "./orders"

export type CashSessionStatus = "OPEN" | "CLOSED"

export type CashMovementType =
  | "WITHDRAWAL"
  | "DEPOSIT"
  | "EXPENSE"
  | "ADJUSTMENT"

export const CASH_MOVEMENT_LABELS: Record<CashMovementType, string> = {
  WITHDRAWAL: "Retiro",
  DEPOSIT: "Ingreso",
  EXPENSE: "Gasto",
  ADJUSTMENT: "Ajuste",
}

export interface CashUserRef {
  id: string
  name: string | null
  username: string | null
}

export interface CashSession {
  id: string
  status: CashSessionStatus
  branchId: string | null
  branchName: string | null
  /** Modo de caja de la sucursal al momento del turno. */
  cashMode?: CashMode
  openedAt: string
  openedBy: CashUserRef | null
  closedAt: string | null
  closedBy: CashUserRef | null
  openingFloat: number
  countedCash: number | null
  expectedCash: number | null
  difference: number | null
  notes: string | null
}

export interface CashMethodRow {
  method: PaymentMethod
  status: PaymentStatus
  total: number
  tips: number
  count: number
}

export interface CashUserRow {
  userId: string | null
  name: string
  username: string | null
  total: number
  tips: number
  count: number
  refunds: number
  /** Efectivo cobrado (importe + propina) por este usuario. */
  cashTotal: number
}

export interface CashSummary {
  sales: number
  tips: number
  count: number
  expectedCash: number
  cash: {
    openingFloat: number
    sales: number
    withdrawals: number
    expenses: number
    deposits: number
    expected: number
    counted: number | null
    difference: number | null
  }
  byMethod: CashMethodRow[]
  byUser: CashUserRow[]
}

export interface CashMovement {
  id: string
  type: CashMovementType
  amount: number
  reason: string
  createdAt: string
  user: CashUserRef | null
}

export interface CashCut {
  id: string
  sessionId: string
  branchId: string | null
  branchName: string | null
  userId: string | null
  user: CashUserRef | null
  countedCash: number
  expectedCash: number
  difference: number
  notes: string | null
  createdAt: string
}

/** Corte parcial con la foto del turno al momento de contar. */
export interface CashCutDetail extends CashCut {
  summary: CashSummary
  movements: CashMovement[]
  pendingReviewCount: number
}

export interface CashCutPrintResult {
  printed: boolean
  terminalId?: string
  ticket?: { actionId: string; status: string }
  warnings?: string[]
  message?: string
}

/** Pago incluido en el detalle de un turno, con su cuenta de origen. */
export interface CashPayment extends Payment {
  order?: {
    id: string
    tableNumber: string | null
    channel?: string | null
    isTakeaway?: boolean
    status?: string | null
    total?: string | null
  } | null
}

export interface CashSessionPayload {
  session: CashSession | null
  summary: CashSummary | null
  mode?: CashMode
  movements?: CashMovement[]
  payments?: CashPayment[]
}

/** Detalle completo de un turno histórico (incluye pagos y movimientos). */
export interface CashSessionDetail {
  session: CashSession
  summary: CashSummary
  mode?: CashMode
  movements: CashMovement[]
  payments: CashPayment[]
}

export interface CashSessionListItem extends CashSession {
  totals: {
    sales: number
    tips: number
    count: number
    refunded: number
  }
}

export interface CashSessionList {
  items: CashSessionListItem[]
  total: number
}

export interface ChargeReportUser {
  userId: string
  name: string
  username: string | null
  count: number
  total: number
  tips: number
  refundedCount: number
  refundedAmount: number
  cancelledCount: number
  cancelledOrders: number
  refundRate: number
  byMethod: Array<{
    method: PaymentMethod
    total: number
    tips: number
    count: number
  }>
}

export interface ChargesReport {
  from: string | null
  to: string | null
  users: ChargeReportUser[]
  totals: {
    count: number
    total: number
    tips: number
    refundedCount: number
    refundedAmount: number
    cancelledOrders: number
  } | null
}

export interface CashReconciliationAlert {
  code: string
  message: string
}

export interface PendingReviewPayment {
  id: string
  orderId: string
  method: PaymentMethod
  amount: number
  tipAmount: number
  reference: string | null
  deviceId: string | null
  createdOfflineAt: string | null
  createdAt: string
  order: {
    id: string
    tableNumber: string | null
    isTakeaway: boolean
  }
}

export interface CashReconciliation {
  sessionId: string
  status: string
  openedAt: string
  openingFloat: number
  cash: {
    openingFloat: number
    sales: number
    tips: number
    withdrawals: number
    expenses: number
    deposits: number
    adjustments: number
    expected: number
  }
  other: { total: number; count: number }
  byMethod: Array<{
    method: PaymentMethod
    total: number
    tips: number
    count: number
  }>
  tips: { total: number; cash: number; other: number }
  totals: { payments: number; amount: number }
  pending: {
    count: number
    amount: number
    items: PendingReviewPayment[]
  }
  proposed: { counted: number; difference: number } | null
  alerts: CashReconciliationAlert[]
}
