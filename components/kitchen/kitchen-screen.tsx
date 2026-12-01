"use client"

import * as React from "react"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { usePersistentTab } from "@/hooks/use-persistent-tab"
import type { KitchenBoard } from "@/lib/kitchen-tickets"
import type {
  KitchenDeliveryPolicy,
  KitchenItem,
  KitchenRound,
} from "@/lib/orders"
import { AdvancedKitchenView } from "./advanced-kitchen-view"
import { KitchenItemBoard } from "./kitchen-item-board"
import { KitchenView } from "./kitchen-view"

/**
 * Dos formas de mirar la misma cocina:
 * - Por comanda: tablero actual (General o Avanzado).
 * - Por artículo: cola transversal con sugerencia y retención.
 */
export function KitchenScreen({
  mode,
  board,
  rounds,
  items,
  canWork,
  suggestedByDefault,
  serverNow,
  roles,
  deliveryPolicy,
  queueMinutes,
  manualPrepMinutes,
  fallbackPrepMinutes,
}: {
  mode: "GENERAL" | "ADVANCED"
  board: KitchenBoard | null
  rounds: KitchenRound[]
  items: KitchenItem[]
  canWork: boolean
  suggestedByDefault: boolean
  serverNow: string
  roles: string[]
  deliveryPolicy: KitchenDeliveryPolicy
  queueMinutes: number
  manualPrepMinutes: number
  fallbackPrepMinutes: number
}) {
  const [tab, setTab] = usePersistentTab(
    "kitchen-view",
    ["board", "items"] as const,
    "board"
  )

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => setTab(value as "board" | "items")}
      className="gap-4"
    >
      <TabsList className="mx-4 mt-4">
        <TabsTrigger type="button" value="board">
          Por comanda
        </TabsTrigger>
        <TabsTrigger type="button" value="items">
          Por artículo
          {items.length > 0 ? (
            <span className="ml-1.5 rounded-full bg-muted px-1.5 text-[10px] tabular-nums">
              {items.length}
            </span>
          ) : null}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="board">
        {mode === "ADVANCED" && board ? (
          <div className="p-4">
            <AdvancedKitchenView
              board={board}
              roles={roles}
              serverNow={serverNow}
            />
          </div>
        ) : (
          <KitchenView
            rounds={rounds}
            canWork={canWork}
            suggestedByDefault={suggestedByDefault}
            serverNow={serverNow}
            queueMinutes={queueMinutes}
            manualPrepMinutes={manualPrepMinutes}
            fallbackPrepMinutes={fallbackPrepMinutes}
          />
        )}
      </TabsContent>

      <TabsContent value="items">
        <div className="p-4">
          <KitchenItemBoard
            items={items}
            canWork={canWork}
            deliveryPolicy={deliveryPolicy}
            serverNow={serverNow}
          />
        </div>
      </TabsContent>
    </Tabs>
  )
}
