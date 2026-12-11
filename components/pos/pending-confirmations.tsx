"use client"

import * as React from "react"
import {
  CheckIcon,
  ClipboardListIcon,
  RefreshCwIcon,
  XIcon,
} from "lucide-react"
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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { API_BASE_URL } from "@/lib/api-base"
import {
  confirmPendingRound,
  listPendingConfirmations,
  rejectPendingRound,
  type PendingRound,
} from "@/lib/pending-order-actions"

const REFRESH_MS = 20_000

function roundLabel(round: Pick<PendingRound, "tableNumber" | "channel" | "isTakeaway">) {
  if (round.tableNumber) return `Mesa ${round.tableNumber}`
  if (round.channel === "DELIVERY") return "Domicilio"
  if (round.isTakeaway) return "Para recoger"
  return "Pedido en línea"
}

/**
 * Bandeja de comandas enviadas desde el QR de mesa.
 *
 * El personal con `orders:draft` las ve en todos los dispositivos de la
 * sucursal. Confirmar crea la ronda real y la manda a cocina; rechazar la
 * cancela y libera la mesa si era la única.
 */
export function PendingConfirmations() {
  const [rounds, setRounds] = React.useState<PendingRound[]>([])
  const [open, setOpen] = React.useState(false)
  const [pending, startTransition] = React.useTransition()
  const [rejecting, setRejecting] = React.useState<PendingRound | null>(null)

  const refresh = React.useCallback(() => {
    startTransition(async () => {
      const result = await listPendingConfirmations()
      if (!result.ok) return
      setRounds(result.data ?? [])
    })
  }, [])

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

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="fixed top-4 right-4 z-30 gap-2 rounded-full shadow-lg"
        onClick={() => setOpen(true)}
      >
        <ClipboardListIcon />
        Por confirmar
        {rounds.length > 0 ? (
          <Badge variant="destructive">{rounds.length}</Badge>
        ) : null}
      </Button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Comandas por confirmar</SheetTitle>
            <SheetDescription>
              Pedidos enviados desde el QR de mesa. Confírmalos para enviarlos a
              cocina o recházalos para liberar la mesa.
            </SheetDescription>
          </SheetHeader>

          <div className="flex flex-col gap-3 overflow-y-auto px-1 pb-4">
            {rounds.length === 0 ? (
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
    </>
  )
}
