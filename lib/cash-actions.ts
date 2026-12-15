"use server"

import { mutateApi, readApi, type ActionResult } from "@/lib/server-api"
import type {
  CashCut,
  CashCutDetail,
  CashCutPrintResult,
  CashMovement,
  CashMovementType,
  CashReconciliation,
  CashSessionDetail,
  CashSessionPayload,
} from "@/lib/cash"

const CASH_PATHS = ["/pos", "/reports", "/dashboard"]

export async function openCashSession(
  openingFloat: number
): Promise<ActionResult<CashSessionPayload>> {
  return mutateApi<CashSessionPayload>(
    "/cash/sessions",
    "POST",
    { openingFloat },
    CASH_PATHS
  )
}

export async function closeCashSession(
  sessionId: string,
  input: { countedCash: number; notes?: string; idempotencyKey?: string }
): Promise<ActionResult<CashSessionPayload>> {
  return mutateApi<CashSessionPayload>(
    `/cash/sessions/${sessionId}/close`,
    "POST",
    input,
    CASH_PATHS
  )
}

export async function addCashMovement(
  sessionId: string,
  input: { type: CashMovementType; amount: number; reason: string }
): Promise<ActionResult<CashMovement>> {
  return mutateApi<CashMovement>(
    `/cash/sessions/${sessionId}/movements`,
    "POST",
    input,
    CASH_PATHS
  )
}

/** Corte parcial ciego: no cierra el turno. */
export async function createCashCut(
  sessionId: string,
  input: { countedCash: number; notes?: string; idempotencyKey?: string }
): Promise<ActionResult<CashCutDetail>> {
  return mutateApi<CashCutDetail>(
    `/cash/sessions/${sessionId}/cuts`,
    "POST",
    input,
    CASH_PATHS
  )
}

export async function listCashCuts(
  sessionId: string
): Promise<ActionResult<CashCut[]>> {
  return readApi<CashCut[]>(
    `/cash/sessions/${encodeURIComponent(sessionId)}/cuts`
  )
}

/** Detalle completo de un turno: resumen, pagos y movimientos. */
export async function getCashSessionDetail(
  sessionId: string
): Promise<ActionResult<CashSessionDetail>> {
  return readApi<CashSessionDetail>(
    `/cash/sessions/${encodeURIComponent(sessionId)}`
  )
}

/** Detalle de un corte parcial con la foto del turno al momento de contar. */
export async function getCashCut(
  cutId: string
): Promise<ActionResult<CashCutDetail>> {
  return readApi<CashCutDetail>(`/cash/cuts/${encodeURIComponent(cutId)}`)
}

export async function printCashCut(
  cutId: string
): Promise<ActionResult<CashCutPrintResult>> {
  return mutateApi<CashCutPrintResult>(
    `/cash/cuts/${cutId}/print`,
    "POST",
    undefined,
    []
  )
}

/** Conciliación del turno. Con `counted` calcula la diferencia sin cerrar. */
export async function getCashReconciliation(
  sessionId: string,
  counted?: number
): Promise<ActionResult<CashReconciliation>> {
  const query =
    counted !== undefined && Number.isFinite(counted)
      ? `?counted=${encodeURIComponent(String(counted))}`
      : ""

  return readApi<CashReconciliation>(
    `/cash/sessions/${sessionId}/reconciliation${query}`
  )
}
