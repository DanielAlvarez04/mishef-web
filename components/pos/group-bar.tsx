"use client"

import * as React from "react"
import { Link2Icon, UnlinkIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useMoney } from "@/lib/currency"
import type { OrderGroupSummary } from "@/lib/orders"
import { cn } from "@/lib/utils"

/**
 * Barra de un grupo de mesas.
 *
 * Muestra el cobro conjunto y un chip por mesa. Los chips son la navegación
 * “Por cuenta”: cada uno abre la comanda de esa cuenta. Las mesas sin cuenta
 * se pueden abrir para capturar su propio pedido dentro del grupo.
 */
export function PosGroupBar({
  group,
  activeOrderId,
  onSelectOrder,
  onOpenTable,
  onChargeTogether,
  onSeparate,
  className,
}: {
  group: OrderGroupSummary | null
  activeOrderId: string
  onSelectOrder: (orderId: string) => void
  onOpenTable: (tableId: string, tableNumber: string) => void
  onChargeTogether: () => void
  onSeparate?: () => void
  className?: string
}) {
  const money = useMoney()

  if (!group || group.status !== "OPEN" || group.tables.length < 2) {
    return null
  }

  const ordersById = new Map(group.orders.map((order) => [order.id, order]))
  const ordersByTable = new Map<string, OrderGroupSummary["orders"][number]>()

  for (const order of group.orders) {
    for (const table of order.tables) {
      ordersByTable.set(table.id, order)
    }
  }

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-muted-foreground">
          {group.label}
        </span>
        {onSeparate ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={onSeparate}
          >
            <UnlinkIcon />
            Separar
          </Button>
        ) : null}
      </div>

      <div className="scroll-fade-x no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        <Button
          type="button"
          size="sm"
          className="shrink-0"
          disabled={group.orders.every(
            (order) =>
              order.status !== "OPEN" || Number(order.balance) <= 0
          )}
          onClick={onChargeTogether}
        >
          <Link2Icon />
          Todo junto · {money(Number(group.totals.balance))}
        </Button>

        {group.tables.map((table) => {
          const order = ordersByTable.get(table.id)
          const summary = order ? ordersById.get(order.id) : null
          const isActive = Boolean(summary && summary.id === activeOrderId)
          const cancelled = summary?.status === "CANCELLED"
          const paid = summary?.status === "CLOSED"
          const label = cancelled
            ? "Cancelada"
            : paid
              ? "Pagada"
              : summary
                ? money(Number(summary.balance))
                : "Sin cuenta"

          return (
            <Button
              key={table.id}
              type="button"
              size="sm"
              variant={isActive ? "default" : "outline"}
              className="shrink-0"
              disabled={Boolean(summary && summary.status !== "OPEN")}
              title={
                summary && summary.status !== "OPEN"
                  ? "Cuenta pagada"
                  : undefined
              }
              onClick={() => {
                if (summary) {
                  onSelectOrder(summary.id)
                } else {
                  onOpenTable(table.id, table.number)
                }
              }}
            >
              <span className="font-semibold">Mesa {table.number}</span>
              <span
                className={cn(
                  "text-[11px]",
                  isActive ? "text-primary-foreground/80" : "text-muted-foreground"
                )}
              >
                {label}
              </span>
            </Button>
          )
        })}
      </div>
    </div>
  )
}
