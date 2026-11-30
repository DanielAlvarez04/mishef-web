"use client"

import * as React from "react"
import {
  Link2Icon,
  ReceiptTextIcon,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { DialogShell } from "@/components/ui/dialog-shell"
import { ChargeDialog } from "@/components/pos/charge-dialog"
import { GroupChargeDialog } from "@/components/pos/group-charge-dialog"
import { useMoney } from "@/lib/currency"
import {
  cancelOrderGroupSplits,
  getOrderGroup,
} from "@/lib/order-groups"
import type {
  Order,
  OrderGroupOrderSummary,
  OrderGroupSummary,
} from "@/lib/orders"
import type { MercadoPagoPointConfig } from "@/lib/mercadopago"

type GroupChargeView = "SCOPE" | "ACCOUNT" | "TOGETHER"

function accountTitle(order: OrderGroupOrderSummary) {
  const prefix = order.ticketNumber
    ? `Cuenta #${String(order.ticketNumber).padStart(3, "0")}`
    : "Cuenta"

  return order.tableNumber ? `${prefix} · Mesa ${order.tableNumber}` : prefix
}

/**
 * Cobro de un grupo de mesas dentro de un solo diálogo.
 *
 * El paso inicial elige “Todo junto” o una cuenta. La cuenta reutiliza el
 * mismo `ChargeDialog` de una cuenta individual, en modo embebido, y al
 * terminar vuelve al selector. “Todo junto” reutiliza el panel de división
 * del grupo.
 */
export function GroupChargeFlow({
  group: initialGroup,
  orders,
  mercadoPago,
  canConfirm,
  onClose,
  onDone,
  onRefresh,
}: {
  group: OrderGroupSummary
  orders: Order[]
  mercadoPago: MercadoPagoPointConfig
  canConfirm: boolean
  onClose: () => void
  onDone: () => void
  onRefresh: () => void
}) {
  const money = useMoney()
  const [group, setGroup] = React.useState(initialGroup)
  const [view, setView] = React.useState<GroupChargeView>("SCOPE")
  const [selectedOrderId, setSelectedOrderId] = React.useState<string | null>(
    null
  )
  const [enteringAccount, setEnteringAccount] = React.useState(false)

  const openOrders = group.orders.filter(
    (order) => order.status === "OPEN" && Number(order.balance) > 0
  )
  const selectedOrder =
    orders.find((order) => order.id === selectedOrderId) ?? null
  const groupBalance = Number(group.totals.balance)

  const refreshGroup = React.useCallback(async () => {
    const result = await getOrderGroup(group.id)

    if (result.ok && result.data) {
      setGroup(result.data)
      onRefresh()
      return result.data
    }

    return null
  }, [group.id, onRefresh])

  const chargeAccount = async (orderId: string) => {
    if (enteringAccount) return

    setEnteringAccount(true)

    try {
      // Si había una división de “Todo junto” sin pagos, se descarta al
      // cambiar a cobro por cuenta para no mezclar dos repartos.
      const cancelled = await cancelOrderGroupSplits(group.id)

      if (!cancelled.ok) {
        toast.error(
          cancelled.message ??
            "Termina la división de «Todo junto» antes de cobrar por cuenta"
        )
        return
      }

      const order = orders.find((entry) => entry.id === orderId)

      if (!order) {
        toast.error("La cuenta ya no está disponible")
        await refreshGroup()
        return
      }

      setSelectedOrderId(orderId)
      setView("ACCOUNT")
    } finally {
      setEnteringAccount(false)
    }
  }

  const handleAccountDone = async () => {
    const updated = await refreshGroup()

    if (
      updated &&
      updated.status === "OPEN" &&
      updated.orders.some(
        (order) =>
          order.status === "OPEN" && Number(order.balance) > 0
      )
    ) {
      setSelectedOrderId(null)
      setView("SCOPE")
      return
    }

    onDone()
  }

  return (
    <DialogShell
      embedded={false}
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      {view === "ACCOUNT" && selectedOrder ? (
        <ChargeDialog
          key={selectedOrder.id}
          embedded
          order={selectedOrder}
          canConfirm={canConfirm}
          mercadoPago={mercadoPago}
          onClose={() => {
            setSelectedOrderId(null)
            setView("SCOPE")
            void refreshGroup()
          }}
          onDone={() => void handleAccountDone()}
        />
      ) : view === "TOGETHER" ? (
        <GroupChargeDialog
          embedded
          group={group}
          mercadoPago={mercadoPago}
          canConfirm={canConfirm}
          open
          onBackToScope={() => {
            setView("SCOPE")
            void refreshGroup()
          }}
          onClose={() => {
            setView("SCOPE")
            void refreshGroup()
          }}
          onDone={onDone}
          onRefresh={() => void refreshGroup()}
        />
      ) : (
        <>
          <div className="scroll-fade-y no-scrollbar min-h-0 flex-1 overflow-y-auto p-6">
            <div className="flex flex-col gap-4">
              <DialogHeader>
                <DialogTitle>Cobrar</DialogTitle>
                <DialogDescription className="truncate">
                  {group.label} · {money(groupBalance)} pendientes
                </DialogDescription>
              </DialogHeader>

              <div className="flex flex-col gap-3">
                <Button
                  type="button"
                  variant="outline"
                  className="h-auto w-full justify-start gap-3 py-4 text-left"
                  disabled={groupBalance <= 0 || enteringAccount}
                  onClick={() => setView("TOGETHER")}
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Link2Icon />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">Todo junto</span>
                    <span className="block text-xs text-muted-foreground">
                      {openOrders.length} cuenta
                      {openOrders.length === 1 ? "" : "s"} ·{" "}
                      {money(groupBalance)} pendientes
                    </span>
                  </span>
                </Button>

                <div className="flex flex-col gap-2">
                  {group.orders.map((order) => {
                    const balance = Number(order.balance)
                    const paid =
                      order.status === "CLOSED" || balance <= 0.004
                    const cancelled = order.status === "CANCELLED"
                    const diners = order.guests || order.partySize

                    return (
                      <Button
                        key={order.id}
                        type="button"
                        variant="outline"
                        className="h-auto w-full justify-start gap-3 py-3 text-left"
                        disabled={
                          paid ||
                          cancelled ||
                          order.status !== "OPEN" ||
                          enteringAccount
                        }
                        onClick={() => void chargeAccount(order.id)}
                      >
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                          <ReceiptTextIcon />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {accountTitle(order)}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {cancelled
                              ? "Cancelada"
                              : paid
                                ? "Pagada"
                                : `${diners} cliente${
                                    diners === 1 ? "" : "s"
                                  } · ${money(balance)} pendientes`}
                          </span>
                        </span>
                      </Button>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="mx-0 mb-0 shrink-0 rounded-none">
            <Button type="button" variant="outline" onClick={onClose}>
              Cerrar
            </Button>
          </DialogFooter>
        </>
      )}
    </DialogShell>
  )
}
