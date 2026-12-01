import { TriangleAlertIcon } from "lucide-react"

import { KitchenScreen } from "@/components/kitchen/kitchen-screen"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { apiFetch } from "@/lib/api"
import type { KitchenBoard } from "@/lib/kitchen-tickets"
import {
  canWorkKitchen,
  type KitchenDeliveryPolicy,
  type KitchenItem,
  type KitchenRound,
} from "@/lib/orders"
import { requireAnyRole } from "@/lib/session"

export default async function KitchenPage() {
  const user = await requireAnyRole(["ADMIN", "WAITER", "KITCHEN"])

  const [
    response,
    settingsResponse,
    ticketsResponse,
    itemsResponse,
    deliveredItemsResponse,
  ] = await Promise.all([
    apiFetch("/kitchen/rounds"),
    apiFetch("/kitchen/settings"),
    apiFetch("/kitchen/tickets"),
    apiFetch("/kitchen/items"),
    apiFetch("/kitchen/items?status=DELIVERED&history=1"),
  ])

  const board: KitchenBoard | null = ticketsResponse.ok
    ? ((await ticketsResponse.json()) as KitchenBoard)
    : null
  const activeItems: KitchenItem[] = itemsResponse.ok
    ? ((await itemsResponse.json()) as KitchenItem[])
    : []
  const deliveredItems: KitchenItem[] = deliveredItemsResponse.ok
    ? ((await deliveredItemsResponse.json()) as KitchenItem[])
    : []
  const itemsById = new Map<string, KitchenItem>()

  for (const item of [...activeItems, ...deliveredItems]) {
    itemsById.set(item.id, item)
  }

  const items = [...itemsById.values()]
  const settings = settingsResponse.ok
    ? ((await settingsResponse.json()) as {
        suggestOrder?: boolean
        deliveryPolicy?: KitchenDeliveryPolicy
        prepMinutes?: number
        queueMinutes?: number
        effectiveMinutes?: number
      })
    : null
  const deliveryPolicy =
    settings?.deliveryPolicy ?? items[0]?.policy ?? "TOGETHER"

  if (board?.mode !== "ADVANCED" && !response.ok) {
    return (
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <Card className="max-w-md text-center">
          <CardHeader className="items-center">
            <TriangleAlertIcon className="size-6 text-destructive" />
            <CardTitle>No se pudo cargar la cocina</CardTitle>
            <CardDescription>
              La API no respondió correctamente. Comprueba que está en marcha e
              inténtalo de nuevo.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  const rounds = response.ok ? ((await response.json()) as KitchenRound[]) : []

  return (
    <div className="flex flex-1 flex-col">
      <KitchenScreen
        mode={board?.mode === "ADVANCED" ? "ADVANCED" : "GENERAL"}
        board={board}
        rounds={rounds}
        items={items}
        canWork={canWorkKitchen(user.roles)}
        suggestedByDefault={settings?.suggestOrder ?? true}
        serverNow={new Date().toISOString()}
        roles={user.roles}
        deliveryPolicy={deliveryPolicy}
        queueMinutes={settings?.queueMinutes ?? 5}
        manualPrepMinutes={settings?.prepMinutes ?? 15}
        fallbackPrepMinutes={
          settings?.effectiveMinutes ?? settings?.prepMinutes ?? 15
        }
      />
    </div>
  )
}
