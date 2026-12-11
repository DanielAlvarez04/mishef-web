"use server"

import { mutateApi, readApi } from "@/lib/server-api"
import type { DigitalMenuOverview } from "@/lib/digital-menu"

const PATHS = ["/menus", "/menu"]

export async function getDigitalMenuOverview() {
  return readApi<DigitalMenuOverview>("/digital-menu")
}

export interface DigitalMenuBannerPresign {
  key: string
  uploadUrl: string
  method: "PUT"
  headers: Record<string, string>
  expiresIn: number
  maxBytes: number
}

/** Firma la subida directa del banner 2:1 a R2. */
export async function presignDigitalMenuBanner(input: {
  contentType: string
  size: number
}) {
  return mutateApi<DigitalMenuBannerPresign>(
    "/digital-menu/banner",
    "POST",
    input,
    PATHS
  )
}

/** Procesa el banner y lo guarda en la configuración de la carta. */
export async function finalizeDigitalMenuBanner(key: string) {
  if (!key) {
    return { ok: false as const, message: "No se recibió la imagen." }
  }

  return mutateApi<{ bannerUrl: string }>(
    "/digital-menu/banner/finalize",
    "POST",
    { key },
    PATHS
  )
}

/** Quita el banner de la carta. */
export async function removeDigitalMenuBanner() {
  return mutateApi("/digital-menu/banner", "DELETE", undefined, PATHS)
}

export async function updateDigitalMenuSettings(input: {
  enabled?: boolean
  orderingEnabled?: boolean
  tableOrderingEnabled?: boolean
  pickupEnabled?: boolean
  deliveryEnabled?: boolean
  deliveryFee?: number
  minOrder?: number
  pickupInstructions?: string | null
  deliveryInstructions?: string | null
  registrationEnabled?: boolean
  guestCheckout?: boolean
  welcomeMessage?: string | null
  footerMessage?: string | null
  showAddress?: boolean
}) {
  return mutateApi<DigitalMenuOverview["settings"]>(
    "/digital-menu/settings",
    "PATCH",
    input,
    PATHS
  )
}

export async function setMenuPublication(id: string, isPublic: boolean) {
  return mutateApi<DigitalMenuOverview["menus"]>(
    `/digital-menu/menus/${id}`,
    "PATCH",
    { isPublic },
    PATHS
  )
}

export async function ensureTableQr(id: string) {
  return mutateApi<{ id: string; number: string; qrToken: string; path: string }>(
    `/digital-menu/tables/${id}/qr`,
    "POST",
    undefined,
    PATHS
  )
}

export async function rotateTableQr(id: string) {
  return mutateApi<{ id: string; number: string; qrToken: string; path: string }>(
    `/digital-menu/tables/${id}/qr/rotate`,
    "POST",
    undefined,
    PATHS
  )
}
