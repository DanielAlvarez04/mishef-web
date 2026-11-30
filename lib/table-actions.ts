"use server"

import { mutateApi, readApi, type ActionResult } from "@/lib/server-api"
import type {
  DiningTable,
  DiningTableReservation,
  DiningTableShape,
  DiningZone,
} from "@/lib/tables"

const PATHS = ["/settings", "/pos"]

export interface DiningTableInput {
  number?: string
  zoneId?: string | null
  shape?: DiningTableShape
  seats?: number
  rotation?: number
  sortOrder?: number
  isActive?: boolean
  posX?: number
  posY?: number
  width?: number
  height?: number
}

export interface DiningZoneInput {
  name?: string
  sortOrder?: number
  canvasWidth?: number
  canvasHeight?: number
  isActive?: boolean
}

export interface DiningLayoutItem {
  id: string
  posX: number
  posY: number
}

export interface TableReservationInput {
  customerName?: string
  partySize?: number
  reservedFor?: string
  notes?: string
}

export async function getDiningTables(): Promise<ActionResult<DiningTable[]>> {
  return readApi<DiningTable[]>("/tables")
}

export async function getDiningZones(): Promise<ActionResult<DiningZone[]>> {
  return readApi<DiningZone[]>("/tables/zones")
}

export async function createDiningTable(
  input: DiningTableInput & { number: string }
): Promise<ActionResult<DiningTable>> {
  return mutateApi<DiningTable>("/tables", "POST", input, PATHS)
}

export async function updateDiningTable(
  id: string,
  input: DiningTableInput
): Promise<ActionResult<DiningTable>> {
  return mutateApi<DiningTable>(`/tables/${id}`, "PATCH", input, PATHS)
}

export async function deleteDiningTable(
  id: string
): Promise<ActionResult<unknown>> {
  return mutateApi(`/tables/${id}`, "DELETE", undefined, PATHS)
}

export async function createTableReservation(
  tableId: string,
  input: TableReservationInput & {
    customerName: string
    reservedFor: string
  }
): Promise<ActionResult<DiningTableReservation>> {
  return mutateApi<DiningTableReservation>(
    `/tables/${tableId}/reservations`,
    "POST",
    input,
    PATHS
  )
}

export async function cancelTableReservation(
  id: string
): Promise<ActionResult<unknown>> {
  return mutateApi(`/tables/reservations/${id}`, "DELETE", undefined, PATHS)
}

export async function createDiningZone(
  input: DiningZoneInput & { name: string }
): Promise<ActionResult<DiningZone>> {
  return mutateApi<DiningZone>("/tables/zones", "POST", input, PATHS)
}

export async function updateDiningZone(
  id: string,
  input: DiningZoneInput
): Promise<ActionResult<DiningZone>> {
  return mutateApi<DiningZone>(`/tables/zones/${id}`, "PATCH", input, PATHS)
}

export async function deleteDiningZone(
  id: string
): Promise<ActionResult<unknown>> {
  return mutateApi(`/tables/zones/${id}`, "DELETE", undefined, PATHS)
}

/** Reordena todas las zonas de la sucursal. */
export async function reorderDiningZones(
  ids: string[]
): Promise<ActionResult<{ updated: number }>> {
  return mutateApi<{ updated: number }>(
    "/tables/zones/reorder",
    "PATCH",
    { ids },
    PATHS
  )
}

/** Guarda solo las mesas que se movieron. */
export async function saveDiningLayout(
  tables: DiningLayoutItem[]
): Promise<ActionResult<{ updated: number }>> {
  return mutateApi<{ updated: number }>(
    "/tables/layout",
    "PATCH",
    { tables },
    PATHS
  )
}
