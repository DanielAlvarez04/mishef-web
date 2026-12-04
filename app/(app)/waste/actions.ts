"use server"

import { mutateApi, type ActionResult } from "@/lib/server-api"
import type { WasteReasonCode } from "@/lib/waste"

export interface WasteInput {
  ingredientId?: string
  itemId?: string
  presentationId?: string
  quantity: string
  reason: WasteReasonCode
  note?: string
  photoKey?: string
}

export async function createWaste(
  input: WasteInput
): Promise<ActionResult<{ id: string; cost: string }>> {
  return mutateApi("/waste", "POST", input, ["/waste", "/reports"])
}

export async function presignWastePhoto(
  contentType: string,
  size: number
): Promise<ActionResult<{ key: string; uploadUrl: string }>> {
  return mutateApi("/waste/photo", "POST", { contentType, size }, [])
}
