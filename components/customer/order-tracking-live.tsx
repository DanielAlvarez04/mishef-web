"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

/** Refresca el seguimiento cuando cambia la ronda, el pago o la cocina. */
export function OrderTrackingLive({ token }: { token: string }) {
  const router = useRouter()

  React.useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") {
      return
    }

    const refresh = () => router.refresh()
    const source = new EventSource(
      `/api/public-orders/${encodeURIComponent(token)}/stream`
    )

    source.onmessage = (message) => {
      try {
        const payload = JSON.parse(message.data) as { type?: string }
        if (payload.type !== "ping") refresh()
      } catch {
        refresh()
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh()
    }

    window.addEventListener("focus", refresh)
    document.addEventListener("visibilitychange", onVisibility)

    return () => {
      source.close()
      window.removeEventListener("focus", refresh)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [token, router])

  return null
}
