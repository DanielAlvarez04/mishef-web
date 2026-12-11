"use client"

import * as React from "react"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"

/** Genera/reutiliza el link de Checkout Pro y lleva al cliente a pagar. */
export function PayOrderButton({ token }: { token: string }) {
  const [loading, setLoading] = React.useState(false)

  async function pay() {
    setLoading(true)
    try {
      const response = await fetch(
        `/api/public-orders/${encodeURIComponent(token)}/payment-link`,
        { method: "POST" }
      )
      const data = (await response.json().catch(() => null)) as {
        message?: string
        checkoutUrl?: string
        paid?: boolean
      } | null

      if (!response.ok) {
        toast.error(data?.message ?? "No se pudo generar el link de pago")
        return
      }

      if (data?.checkoutUrl) {
        window.location.assign(data.checkoutUrl)
        return
      }

      if (data?.paid) {
        window.location.reload()
        return
      }

      toast.error("El link de pago no está disponible. Paga al recoger o entregar.")
    } catch {
      toast.error("No se pudo contactar con Mercado Pago")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Button type="button" onClick={pay} disabled={loading} className="w-full">
      {loading ? <Loader2Icon className="animate-spin" /> : null}
      {loading ? "Abriendo Mercado Pago…" : "Pagar en línea"}
    </Button>
  )
}
