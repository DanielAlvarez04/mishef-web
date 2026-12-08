import { getPurchase } from "@/app/(app)/purchases/actions"
import type { PurchaseDetail } from "@/lib/purchases"

/**
 * Espera a que el worker de IA termine de leer una compra.
 *
 * La captura crea la compra en `PROCESSING` y la extracción corre en segundo
 * plano. Este helper consulta el detalle hasta que sale de ese estado para
 * poder abrir la revisión con los datos listos.
 */
export async function waitForPurchaseReady(
  id: string,
  options?: { intervalMs?: number; timeoutMs?: number }
): Promise<PurchaseDetail> {
  const intervalMs = options?.intervalMs ?? 2500
  const timeoutMs = options?.timeoutMs ?? 120000
  const startedAt = Date.now()

  while (Date.now() - startedAt < timeoutMs) {
    const result = await getPurchase(id)

    if (!result.ok || !result.data) {
      throw new Error(result.message ?? "No se pudo leer el ticket")
    }

    const purchase = result.data

    if (purchase.status === "FAILED") {
      throw new Error("La IA no pudo leer el ticket")
    }

    if (purchase.status !== "PROCESSING") {
      return purchase
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }

  throw new Error("La lectura del ticket tardó demasiado")
}
