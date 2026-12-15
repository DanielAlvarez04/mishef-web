"use client"

import { useEffect } from "react"
import { usePathname, useRouter } from "next/navigation"
import { toast } from "sonner"

import { useNotificationSounds } from "@/hooks/use-notification-sounds"
import { API_BASE_URL } from "@/lib/api-base"
import {
  notificationPermission,
  pageIsUnfocused,
  playNotificationSound,
  showSystemNotification,
  unlockNotificationAudio,
  vibrateNotification,
} from "@/lib/notifications"
import {
  enableOrderNotifications,
  hasPushSubscription,
  pushSupportHint,
  syncPushSubscription,
} from "@/lib/push"
import {
  TOUR_END_EVENT,
  hasFirstArticleTourParam,
  isTourActive,
} from "@/lib/tour-events"

interface OrderReadyEvent {
  type?: string
  orderId?: string
  roundId?: string
  userId?: string | null
  tableNumber?: string | null
  itemName?: string | null
}

/**
 * Avisos de pedidos listos fuera del POS.
 *
 * El POS ya tiene su propio flujo con la acción «Ver listos»; este componente
 * cubre el resto del panel para que el mesero/admin reciba el aviso aunque
 * esté en Reportes, Catálogo o con la pestaña en segundo plano.
 */
export function OrderReadyNotifications({
  userId,
  enabled,
}: {
  userId: string
  enabled: boolean
}) {
  const pathname = usePathname()
  const router = useRouter()
  const inPos = pathname === "/pos" || pathname.startsWith("/pos/")
  useNotificationSounds()

  // Pide permiso una vez por sesión; el clic del toast es un gesto válido.
  // Después del onboarding se espera a que termine el tour de primer artículo
  // para no interrumpirlo con el aviso de notificaciones.
  useEffect(() => {
    if (!enabled || notificationPermission() !== "default") return

    let cancelled = false
    let removeTourListener: (() => void) | null = null

    const prompt = () => {
      if (cancelled || notificationPermission() !== "default") return

      const key = "np-notifications-prompted"

      try {
        if (window.sessionStorage.getItem(key)) return
        window.sessionStorage.setItem(key, "1")
      } catch {
        // Sin sessionStorage se muestra igual; solo puede repetirse.
      }

      toast("Recibe avisos cuando la cocina termine", {
        description:
          "Activa las notificaciones para enterarte aunque estés en otra pestaña.",
        duration: 10_000,
        action: {
          label: "Activar",
          onClick: () => {
            unlockNotificationAudio()
            void enableOrderNotifications().then(async (enabled) => {
              if (!enabled) toast.error(await pushSupportHint())
            })
          },
        },
      })
    }

    if (!hasFirstArticleTourParam() && !isTourActive()) {
      prompt()
      return
    }

    const onTourEnd = () => {
      removeTourListener?.()
      removeTourListener = null
      prompt()
    }

    window.addEventListener(TOUR_END_EVENT, onTourEnd)
    removeTourListener = () => {
      window.removeEventListener(TOUR_END_EVENT, onTourEnd)
    }

    return () => {
      cancelled = true
      removeTourListener?.()
    }
  }, [enabled])

  // Si el permiso ya estaba concedido, renueva la suscripción push del
  // dispositivo (por ejemplo, tras cambiar de navegador o de usuario).
  useEffect(() => {
    if (!enabled || notificationPermission() !== "granted") return

    void syncPushSubscription()
  }, [enabled])

  useEffect(() => {
    if (
      !enabled ||
      inPos ||
      typeof window === "undefined" ||
      typeof EventSource === "undefined"
    ) {
      return
    }

    const source = new EventSource(`${API_BASE_URL}/orders/stream`, {
      withCredentials: true,
    })

    source.onmessage = (message) => {
      let event: OrderReadyEvent

      try {
        event = JSON.parse(message.data) as OrderReadyEvent
      } catch {
        return
      }

      if (event.type !== "ROUND_UPDATED" || event.userId !== userId) return

      const target = event.tableNumber ? `Mesa ${event.tableNumber}` : "Pedido"
      const title = event.itemName
        ? `${target} · ${event.itemName} listo`
        : `${target} · Pedido listo`
      const body = "Cocina terminó la comanda."
      const tag = `order-ready-${event.roundId ?? event.orderId ?? "order"}`

      playNotificationSound("ready")

      if (pageIsUnfocused()) {
        // Con push registrado, el service worker se encarga y evita duplicar
        // el aviso. Sin push (desarrollo o permiso pendiente), se usa la
        // notificación local como respaldo.
        void hasPushSubscription().then((hasPush) => {
          if (hasPush) return

          void showSystemNotification(title, {
            body,
            tag,
            url: "/pos",
            renotify: true,
          }).then((shown) => {
            if (!shown) vibrateNotification()
          })
        })
      } else {
        vibrateNotification()
      }

      toast.success(title, {
        description: body,
        duration: 10_000,
        action: {
          label: "Abrir POS",
          onClick: () => router.push("/pos"),
        },
      })
    }

    return () => source.close()
  }, [enabled, inPos, router, userId])

  return null
}
