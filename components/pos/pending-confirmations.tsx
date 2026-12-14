"use client"

import * as React from "react"
import { CheckIcon, LandmarkIcon, RefreshCwIcon, XIcon } from "lucide-react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { API_BASE_URL } from "@/lib/api-base"
import { confirmPayment } from "@/lib/payment-actions"
import {
  confirmPendingRound,
  listPendingConfirmations,
  listPendingTransfers,
  rejectPendingRound,
  rejectPendingTransfer,
  type PendingRound,
  type PendingTransfer,
} from "@/lib/pending-order-actions"

const REFRESH_MS = 20_000

interface PendingConfirmationsContextValue {
  count: number
  open: () => void
}

const PendingConfirmationsContext =
  React.createContext<PendingConfirmationsContextValue | null>(null)

export function usePendingConfirmations() {
  const value = React.useContext(PendingConfirmationsContext)

  if (!value) {
    throw new Error(
      "usePendingConfirmations debe usarse dentro de PendingConfirmationsProvider"
    )
  }

  return value
}

function roundLabel(round: Pick<PendingRound, "tableNumber" | "channel" | "isTakeaway">) {
  if (round.tableNumber) return `Mesa ${round.tableNumber}`
  if (round.channel === "DELIVERY") return "A domicilio"
  if (round.isTakeaway) return "Para llevar"
  return "Pedido en línea"
}

function transferLabel(
  transfer: Pick<PendingTransfer, "channel" | "isTakeaway">
) {
  if (transfer.channel === "DELIVERY") return "A domicilio"
  if (transfer.isTakeaway) return "Para llevar"
  return "Pedido en línea"
}

/**
 * Bandeja de comandas enviadas desde el QR de mesa.
 *
 * El personal con `orders:draft` las ve en todos los dispositivos de la
 * sucursal. Confirmar crea la ronda real y la manda a cocina; rechazar la
 * cancela y libera la mesa si era la única.
 */
export function PendingConfirmationsProvider({
  children,
  canConfirmPayments = true,
}: {
  children: React.ReactNode
  canConfirmPayments?: boolean
}) {
  const [rounds, setRounds] = React.useState<PendingRound[]>([])
  const [transfers, setTransfers] = React.useState<PendingTransfer[]>([])
  const [open, setOpen] = React.useState(false)
  const [pending, startTransition] = React.useTransition()
  const [rejecting, setRejecting] = React.useState<PendingRound | null>(null)
  const [rejectingTransfer, setRejectingTransfer] =
    React.useState<PendingTransfer | null>(null)

  const refresh = React.useCallback(() => {
    startTransition(async () => {
      const [roundsResult, transfersResult] = await Promise.all([
        listPendingConfirmations(),
        canConfirmPayments
          ? listPendingTransfers()
          : Promise.resolve({ ok: true as const, data: [] as PendingTransfer[] }),
      ])

      if (roundsResult.ok) setRounds(roundsResult.data ?? [])
      if (transfersResult.ok) setTransfers(transfersResult.data ?? [])
    })
  }, [canConfirmPayments])

  React.useEffect(() => {
    refresh()
    const timer = window.setInterval(refresh, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [refresh])

  React.useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") {
      return
    }

    let source: EventSource | null = null
    try {
      source = new EventSource(`${API_BASE_URL}/orders/stream`, {
        withCredentials: true,
      })
      source.onmessage = (message) => {
        try {
          const event = JSON.parse(message.data) as { type?: string }
          if (
            event.type === "ROUND_PENDING_CONFIRMATION" ||
            event.type === "ROUND_CONFIRMED" ||
            event.type === "ROUND_REJECTED"
          ) {
            refresh()
          }
        } catch {
          // Ignorar mensajes que no sean JSON.
        }
      }
    } catch {
      // El polling sigue funcionando.
    }

    return () => source?.close()
  }, [refresh])

  const confirm = (round: PendingRound) => {
    startTransition(async () => {
      const result = await confirmPendingRound(round.orderId, round.id)
      if (!result.ok) {
        toast.error(result.message ?? "No se pudo confirmar la comanda")
        return
      }
      toast.success(`${roundLabel(round)} enviada a cocina`)
      setRounds((current) => current.filter((item) => item.id !== round.id))
    })
  }

  const reject = (round: PendingRound) => {
    startTransition(async () => {
      const result = await rejectPendingRound(
        round.orderId,
        round.id,
        "Rechazada por el mesero"
      )
      if (!result.ok) {
        toast.error(result.message ?? "No se pudo rechazar la comanda")
        return
      }
      toast.success("Comanda rechazada")
      setRounds((current) => current.filter((item) => item.id !== round.id))
      setRejecting(null)
    })
  }

  const confirmTransfer = (transfer: PendingTransfer) => {
    startTransition(async () => {
      const result = await confirmPayment(transfer.paymentId)
      if (!result.ok) {
        toast.error(result.message ?? "No se pudo confirmar la transferencia")
        return
      }
      toast.success(
        `Transferencia ${transfer.reference ?? "del pedido"} confirmada`
      )
      setTransfers((current) =>
        current.filter((item) => item.id !== transfer.id)
      )
      refresh()
    })
  }

  const rejectTransfer = (transfer: PendingTransfer) => {
    startTransition(async () => {
      const result = await rejectPendingTransfer(
        transfer.orderId,
        transfer.id,
        "Transferencia no recibida"
      )
      if (!result.ok) {
        toast.error(result.message ?? "No se pudo rechazar la transferencia")
        return
      }
      toast.success("Pedido con transferencia rechazado")
      setTransfers((current) =>
        current.filter((item) => item.id !== transfer.id)
      )
      setRejectingTransfer(null)
      refresh()
    })
  }

  return (
    <PendingConfirmationsContext.Provider
      value={{
        count: rounds.length + transfers.length,
        open: () => setOpen(true),
      }}
    >
      {children}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Comandas por confirmar</SheetTitle>
            <SheetDescription>
              Pedidos en línea y desde el QR de mesa. Confírmalos para enviarlos
              a cocina o recházalos para liberar la mesa.
            </SheetDescription>
          </SheetHeader>

          <div className="flex flex-col gap-3 overflow-y-auto px-1 pb-4">
            {transfers.length > 0 ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <LandmarkIcon className="size-4 text-muted-foreground" />
                  Transferencias por verificar
                  <span className="text-xs font-semibold tabular-nums text-primary">
                    {transfers.length}
                  </span>
                </div>

                {transfers.map((transfer) => (
                  <div
                    key={transfer.id}
                    className="flex flex-col gap-3 rounded-xl border p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col">
                        <span className="font-medium">
                          {transferLabel(transfer)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {transfer.reference ?? "Sin referencia"} ·{" "}
                          {transfer.customerName ?? "Cliente en línea"} ·{" "}
                          {new Date(transfer.createdAt).toLocaleTimeString(
                            "es-MX",
                            { hour: "2-digit", minute: "2-digit" }
                          )}
                        </span>
                        {transfer.deliveryAddress ? (
                          <span className="text-xs text-muted-foreground">
                            {transfer.deliveryAddress}
                          </span>
                        ) : null}
                      </div>
                      <span className="font-semibold tabular-nums">
                        ${transfer.amount.toFixed(2)}
                      </span>
                    </div>

                    <ul className="flex flex-col gap-1 text-sm">
                      {transfer.items.map((item) => (
                        <li key={item.id} className="flex justify-between gap-2">
                          <span>
                            {item.quantity}× {item.name}
                            {item.variant ? ` (${item.variant})` : ""}
                          </span>
                          <span className="text-muted-foreground tabular-nums">
                            ${item.total.toFixed(2)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => confirmTransfer(transfer)}
                        disabled={pending || !canConfirmPayments}
                      >
                        <CheckIcon />
                        Confirmar pago
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setRejectingTransfer(transfer)}
                        disabled={pending || !canConfirmPayments}
                      >
                        <XIcon />
                        Rechazar
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {rounds.length === 0 && transfers.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No hay comandas pendientes.
              </p>
            ) : null}

            {rounds.map((round) => (
              <div
                key={round.id}
                className="flex flex-col gap-3 rounded-xl border p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="font-medium">
                      {roundLabel(round)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {round.customerName ?? "Cliente en línea"} ·{" "}
                      {new Date(round.createdAt).toLocaleTimeString("es-MX", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    {round.deliveryAddress ? (
                      <span className="text-xs text-muted-foreground">
                        {round.deliveryAddress}
                      </span>
                    ) : null}
                  </div>
                  <span className="font-semibold tabular-nums">
                    ${round.total.toFixed(2)}
                  </span>
                </div>

                <ul className="flex flex-col gap-1 text-sm">
                  {round.items.map((item) => (
                    <li key={item.id} className="flex justify-between gap-2">
                      <span>
                        {item.quantity}× {item.name}
                        {item.variant ? ` (${item.variant})` : ""}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        ${item.total.toFixed(2)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => confirm(round)}
                    disabled={pending}
                  >
                    <CheckIcon />
                    Confirmar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setRejecting(round)}
                    disabled={pending}
                  >
                    <XIcon />
                    Rechazar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={refresh}
                    disabled={pending}
                    aria-label="Actualizar"
                  >
                    <RefreshCwIcon />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog
        open={rejecting !== null}
        onOpenChange={(next) => !next && setRejecting(null)}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive">
              <XIcon />
            </AlertDialogMedia>
            <AlertDialogTitle>Rechazar comanda</AlertDialogTitle>
            <AlertDialogDescription>
              {rejecting
                ? `${roundLabel(rejecting)} se cancelará y no llegará a cocina.`
                : "La comanda se cancelará y no llegará a cocina."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => rejecting && reject(rejecting)}
            >
              Rechazar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={rejectingTransfer !== null}
        onOpenChange={(next) => !next && setRejectingTransfer(null)}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive">
              <XIcon />
            </AlertDialogMedia>
            <AlertDialogTitle>Rechazar transferencia</AlertDialogTitle>
            <AlertDialogDescription>
              {rejectingTransfer
                ? `${rejectingTransfer.reference ?? "Este pedido"} se cancelará y el cobro pendiente quedará anulado.`
                : "El pedido se cancelará y el cobro pendiente quedará anulado."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() =>
                rejectingTransfer && rejectTransfer(rejectingTransfer)
              }
            >
              Rechazar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PendingConfirmationsContext.Provider>
  )
}
