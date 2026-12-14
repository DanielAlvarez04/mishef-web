"use client"

import * as React from "react"
import { HandCoinsIcon, Loader2Icon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useMoney } from "@/lib/currency"
import type { PendingTipOrder } from "@/lib/orders"
import { registerTip } from "@/lib/payment-actions"
import { cn } from "@/lib/utils"

const TIP_OPTIONS = [0, 10, 15, 20]

/**
 * Propina posterior al cierre.
 *
 * La cuenta ya liberó la mesa y sigue en «Cuentas pendientes» durante 5
 * minutos. Aquí se elige la propina y se adjunta al pago confirmado de la
 * cuenta. Un monto de 0 la marca como revisada sin propina.
 */
export function PosTipDialog({
  order,
  open,
  onOpenChange,
  onDone,
}: {
  order: PendingTipOrder | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: (orderId: string) => void
}) {
  const money = useMoney()
  const [amountInput, setAmountInput] = React.useState("")
  const [tipPercent, setTipPercent] = React.useState<number | null>(null)
  const [pending, setPending] = React.useState(false)

  const total = order ? Math.max(Number(order.total) || 0, 0) : 0
  const amount = Math.max(Number(amountInput) || 0, 0)
  const label = order?.tableNumber
    ? `Mesa ${order.tableNumber}`
    : order?.channel === "DELIVERY"
      ? "A domicilio"
      : order?.channel === "PHONE"
        ? "Teléfono"
        : order?.channel === "COUNTER"
          ? order.isTakeaway
            ? "Para llevar"
            : "Mostrador"
          : "Cuenta"

  const submit = async () => {
    if (!order) return

    setPending(true)

    try {
      const result = await registerTip(order.id, {
        amount: Math.round(amount * 100) / 100,
        tipPercent: amount > 0 ? tipPercent : null,
      })

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo registrar la propina")
        return
      }

      toast.success(
        amount > 0 ? "Propina registrada" : "Cuenta marcada sin propina",
        amount > 0 ? { description: money(amount) } : undefined
      )
      onDone(order.id)
      onOpenChange(false)
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HandCoinsIcon className="size-4" />
            Registrar propina
          </DialogTitle>
          <DialogDescription>
            {label} · Total {money(total)}. La propina se sumará al pago de la
            cuenta.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-4">
            {TIP_OPTIONS.map((percent) => {
              const suggested =
                percent === 0 ? 0 : Math.round(total * percent) / 100
              const active =
                percent === 0
                  ? amount === 0
                  : Math.abs(amount - suggested) < 0.005

              return (
                <button
                  key={percent}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setAmountInput(
                      percent === 0 ? "" : suggested.toFixed(2)
                    )
                    setTipPercent(percent === 0 ? null : percent)
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center gap-0.5 rounded-lg border p-3 text-center text-sm transition-colors",
                    active
                      ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                      : "bg-card hover:bg-muted/50"
                  )}
                >
                  <span className="font-medium">
                    {percent === 0 ? "Sin propina" : `${percent}%`}
                  </span>
                  <span className="text-[10px] text-muted-foreground tabular-nums">
                    {money(suggested)}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="pos-tip-amount">Propina</Label>
            <Input
              id="pos-tip-amount"
              type="number"
              inputMode="decimal"
              min="0"
              value={amountInput}
              onChange={(event) => {
                setAmountInput(event.target.value)
                setTipPercent(null)
              }}
              placeholder="0.00"
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancelar
          </Button>
          <Button type="button" onClick={() => void submit()} disabled={pending}>
            {pending ? (
              <Loader2Icon className="animate-spin" />
            ) : (
              <HandCoinsIcon />
            )}
            {amount > 0 ? "Registrar propina" : "Guardar sin propina"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
