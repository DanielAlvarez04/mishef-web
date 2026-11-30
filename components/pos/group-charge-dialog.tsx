"use client"

import * as React from "react"
import {
  ArrowLeftRightIcon,
  BanknoteIcon,
  CheckCircle2Icon,
  CopyIcon,
  CreditCardIcon,
  LinkIcon,
  Loader2Icon,
  SmartphoneIcon,
} from "lucide-react"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { useMoney } from "@/lib/currency"
import { isPdvTerminal, type MercadoPagoPointConfig } from "@/lib/mercadopago"
import {
  cancelGroupLink,
  cancelGroupPointCharge,
  cancelPaymentBatch,
  confirmPaymentBatch,
  createGroupLink,
  createGroupPointCharge,
  registerGroupPayment,
  syncGroupLink,
  syncGroupPointCharge,
  type PaymentBatchSummary,
} from "@/lib/order-groups"
import {
  PAYMENT_METHOD_LABELS,
  type OrderGroupSummary,
  type PaymentMethod,
} from "@/lib/orders"
import { cn } from "@/lib/utils"

const METHOD_ICONS: Record<PaymentMethod, typeof BanknoteIcon> = {
  CASH: BanknoteIcon,
  CARD: CreditCardIcon,
  TRANSFER: ArrowLeftRightIcon,
  MERCADO_PAGO_POINT: SmartphoneIcon,
  MERCADO_PAGO_LINK: LinkIcon,
}

export function GroupChargeDialog({
  group,
  mercadoPago,
  canConfirm,
  open,
  onClose,
  onDone,
  onRefresh,
}: {
  group: OrderGroupSummary
  mercadoPago: MercadoPagoPointConfig
  canConfirm: boolean
  open: boolean
  onClose: () => void
  onDone: () => void
  onRefresh: () => void
}) {
  const money = useMoney()
  const terminals = mercadoPago.terminals.filter((terminal) =>
    isPdvTerminal(terminal)
  )
  const [method, setMethod] = React.useState<PaymentMethod>("CASH")
  const [terminalId, setTerminalId] = React.useState(
    terminals.find((terminal) => terminal.isDefault)?.id ??
      terminals[0]?.id ??
      ""
  )
  const [cashInput, setCashInput] = React.useState("")
  const [referenceInput, setReferenceInput] = React.useState("")
  const [tipInput, setTipInput] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [batch, setBatch] = React.useState<PaymentBatchSummary | null>(null)
  const [linkCopied, setLinkCopied] = React.useState(false)
  const dialogId = React.useId()
  const attemptKeyRef = React.useRef(`group-${group.id}-${dialogId}`)

  const balance = Number(group.totals.balance)
  const tip = Number(tipInput) || 0
  const charged = balance + tip
  const cashReceived = Number(cashInput) || charged
  const change = Math.max(0, cashReceived - charged)
  const remotePending =
    batch?.status === "PENDING" &&
    (batch.method === "MERCADO_PAGO_POINT" ||
      batch.method === "MERCADO_PAGO_LINK")
  const isProviderBatch =
    batch?.method === "MERCADO_PAGO_POINT" ||
    batch?.method === "MERCADO_PAGO_LINK"
  const pendingManual = batch?.status === "PENDING" && !isProviderBatch
  const done = batch?.status === "CONFIRMED"
  const batchId = batch?.id
  const batchMethod = batch?.method
  const batchStatus = batch?.status
  const refreshRef = React.useRef(onRefresh)

  React.useEffect(() => {
    refreshRef.current = onRefresh
  }, [onRefresh])

  React.useEffect(() => {
    if (!open || !batchId || batchStatus !== "PENDING") return
    if (
      batchMethod !== "MERCADO_PAGO_POINT" &&
      batchMethod !== "MERCADO_PAGO_LINK"
    ) {
      return
    }

    let cancelled = false

    const sync = async () => {
      const result =
        batchMethod === "MERCADO_PAGO_POINT"
          ? await syncGroupPointCharge(batchId)
          : await syncGroupLink(batchId)

      if (cancelled || !result.ok || !result.data) return

      setBatch(result.data)

      if (result.data.status === "CONFIRMED") {
        toast.success("Cobro conjunto confirmado")
        refreshRef.current()
      } else if (
        result.data.status === "CANCELLED" ||
        result.data.status === "REFUNDED"
      ) {
        toast.error("El cobro conjunto no se completó")
        refreshRef.current()
      }
    }

    void sync()
    const timer = window.setInterval(() => void sync(), 3000)

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [batchId, batchMethod, batchStatus, open])

  const chooseCardTarget = (target: "POINT" | "MANUAL") => {
    setMethod(
      target === "POINT" && terminals.length > 0
        ? "MERCADO_PAGO_POINT"
        : "CARD"
    )
  }

  const handleCharge = async (confirmPayment = true) => {
    if (busy || remotePending) return

    if (method === "MERCADO_PAGO_POINT" && !terminalId) {
      toast.error("Selecciona una terminal")
      return
    }

    setBusy(true)

    try {
      const idempotencyKey = attemptKeyRef.current

      if (method === "MERCADO_PAGO_POINT") {
        const result = await createGroupPointCharge(group.id, {
          amount: balance,
          terminalId,
          idempotencyKey,
        })

        if (!result.ok || !result.data) {
          toast.error(result.message ?? "No se pudo enviar a la terminal")
          return
        }

        setBatch(result.data)
        toast.success("Cobro enviado a la terminal")
        return
      }

      if (method === "MERCADO_PAGO_LINK") {
        const result = await createGroupLink(group.id, {
          amount: balance,
          tipAmount: tip,
          idempotencyKey,
        })

        if (!result.ok || !result.data) {
          toast.error(result.message ?? "No se pudo crear el link")
          return
        }

        setBatch(result.data)
        toast.success("Link de pago creado")
        return
      }

      const result = await registerGroupPayment(group.id, {
        method: method === "CARD" ? "CARD" : method,
        amount: balance,
        tipAmount: tip,
        cashReceived: method === "CASH" ? cashReceived : undefined,
        changeGiven: method === "CASH" ? change : undefined,
        reference: referenceInput.trim() || undefined,
        confirm: confirmPayment,
        idempotencyKey,
      })

      if (!result.ok || !result.data) {
        toast.error(result.message ?? "No se pudo cobrar el grupo")
        return
      }

      setBatch(result.data)
      toast.success(
        confirmPayment ? "Grupo cobrado" : "Cobro del grupo registrado"
      )
      onRefresh()
    } finally {
      setBusy(false)
    }
  }

  const handleCancelRemote = async () => {
    if (!batch) return

    setBusy(true)

    try {
      const result =
        batch.method === "MERCADO_PAGO_POINT"
          ? await cancelGroupPointCharge(batch.id)
          : await cancelGroupLink(batch.id)

      if (!result.ok || !result.data) {
        toast.error(result.message ?? "No se pudo cancelar el cobro")
        return
      }

      setBatch(result.data)
      toast.success("Cobro cancelado")
      onRefresh()
    } finally {
      setBusy(false)
    }
  }

  const handleConfirmBatch = async () => {
    if (!batch) return

    setBusy(true)

    try {
      const result = await confirmPaymentBatch(batch.id)

      if (!result.ok || !result.data) {
        toast.error(result.message ?? "No se pudo confirmar el cobro")
        return
      }

      setBatch(result.data)
      toast.success("Cobro conjunto confirmado")
      onRefresh()
    } finally {
      setBusy(false)
    }
  }

  const handleCancelPending = async () => {
    if (!batch) return

    setBusy(true)

    try {
      const result = await cancelPaymentBatch(
        batch.id,
        "Cancelado desde el POS"
      )

      if (!result.ok || !result.data) {
        toast.error(result.message ?? "No se pudo cancelar el cobro")
        return
      }

      setBatch(result.data)
      toast.success("Cobro cancelado")
      onRefresh()
    } finally {
      setBusy(false)
    }
  }

  const copyLink = async () => {
    if (!batch?.providerCheckoutUrl) return
    await navigator.clipboard.writeText(batch.providerCheckoutUrl)
    setLinkCopied(true)
    toast.success("Link copiado")
  }

  const cards: Array<{ id: PaymentMethod; target?: "POINT" | "MANUAL" }> = [
    { id: "CASH" },
    { id: "CARD", target: "MANUAL" },
    ...(terminals.length > 0
      ? [{ id: "CARD" as const, target: "POINT" as const }]
      : []),
    { id: "TRANSFER" },
    ...(mercadoPago.linkEnabled
      ? [{ id: "MERCADO_PAGO_LINK" as const }]
      : []),
  ]

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) return
        if (remotePending) {
          toast.info("Cancela el cobro en la terminal antes de salir.")
          return
        }
        onClose()
      }}
    >
      <DialogContent
        mobile="full"
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0! sm:max-w-lg"
      >
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>Cobrar todo junto</DialogTitle>
          <DialogDescription>
            {group.label} · {money(balance)} pendientes
          </DialogDescription>
        </DialogHeader>

        <div className="scroll-fade-y no-scrollbar min-h-0 flex-1 overflow-y-auto px-6 py-4">
          {done ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <CheckCircle2Icon className="size-12 text-emerald-600" />
              <p className="text-lg font-semibold">Grupo cobrado</p>
              <p className="text-sm text-muted-foreground">
                {money(Number(batch.amount) + Number(batch.tipAmount))}
              </p>
            </div>
          ) : pendingManual ? (
            <div className="flex flex-col gap-4">
              <div className="rounded-lg border bg-secondary/40 p-4">
                <p className="font-medium">Cobro registrado</p>
                <p className="text-sm text-muted-foreground">
                  Está pendiente de confirmar. Si tienes permiso, puedes
                  confirmarlo ahora.
                </p>
              </div>
              <div className="rounded-lg border">
                {batch.payments.map((payment) => (
                  <div
                    key={payment.id}
                    className="flex items-center justify-between border-b px-3 py-2 text-sm last:border-b-0"
                  >
                    <span>Mesa {payment.order.tableNumber ?? "—"}</span>
                    <span className="tabular-nums">
                      {money(Number(payment.amount))}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                {canConfirm ? (
                  <Button
                    type="button"
                    className="flex-1"
                    disabled={busy}
                    onClick={() => void handleConfirmBatch()}
                  >
                    {busy ? <Loader2Icon className="animate-spin" /> : null}
                    Confirmar cobro
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  disabled={busy}
                  onClick={() => void handleCancelPending()}
                >
                  Cancelar cobro
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="flex-1"
                  onClick={onClose}
                >
                  Cerrar
                </Button>
              </div>
            </div>
          ) : remotePending ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3 rounded-lg border bg-secondary/40 p-4">
                <Loader2Icon className="size-5 animate-spin text-primary" />
                <div className="min-w-0">
                  <p className="font-medium">
                    {batch.method === "MERCADO_PAGO_POINT"
                      ? "Esperando la terminal"
                      : "Esperando el pago del link"}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {batch.providerStatusDetail ??
                      batch.providerStatus ??
                      "Pendiente"}
                  </p>
                </div>
              </div>

              {batch.providerCheckoutUrl ? (
                <div className="flex flex-col gap-2">
                  <Label>Link de pago</Label>
                  <div className="flex gap-2">
                    <Input readOnly value={batch.providerCheckoutUrl} />
                    <Button type="button" variant="outline" onClick={copyLink}>
                      {linkCopied ? <CheckCircle2Icon /> : <CopyIcon />}
                    </Button>
                  </div>
                </div>
              ) : null}

              <div className="rounded-lg border">
                {group.orders.map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between border-b px-3 py-2 text-sm last:border-b-0"
                  >
                    <span>
                      Mesa {order.tableNumber ?? "—"}
                    </span>
                    <span className="tabular-nums">
                      {money(Number(order.balance))}
                    </span>
                  </div>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void handleCancelRemote()}
              >
                Cancelar cobro
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              <div className="rounded-lg border">
                {group.orders.map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between border-b px-3 py-2 text-sm last:border-b-0"
                  >
                    <span>Mesa {order.tableNumber ?? "—"}</span>
                    <span className="tabular-nums">
                      {money(Number(order.balance))}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between bg-secondary/40 px-3 py-2 font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums">{money(balance)}</span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="group-tip">Propina</Label>
                <Input
                  id="group-tip"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={tipInput}
                  onChange={(event) =>
                    setTipInput(event.target.value.replace(/[^\d.]/g, ""))
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                {cards.map((card) => {
                  const active =
                    card.id === "CARD"
                      ? method === "CARD" ||
                        (card.target === "POINT" && method === "MERCADO_PAGO_POINT")
                      : method === card.id
                  const Icon = METHOD_ICONS[card.id]

                  return (
                    <Button
                      key={`${card.id}-${card.target ?? "default"}`}
                      type="button"
                      variant="outline"
                      className={cn(
                        "h-auto justify-start gap-2 py-3",
                        active && "border-primary bg-primary/10"
                      )}
                      onClick={() => {
                        if (card.id === "CARD" && card.target) {
                          chooseCardTarget(card.target)
                        } else {
                          setMethod(card.id)
                        }
                      }}
                    >
                      <Icon />
                      <span className="text-left text-sm">
                        {card.id === "CARD" && card.target === "POINT"
                          ? "Terminal Point"
                          : card.id === "CARD"
                            ? "Tarjeta manual"
                            : PAYMENT_METHOD_LABELS[card.id]}
                      </span>
                    </Button>
                  )
                })}
              </div>

              {method === "CASH" ? (
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="group-cash">Efectivo recibido</Label>
                    <Input
                      id="group-cash"
                      inputMode="decimal"
                      placeholder={charged.toFixed(2)}
                      value={cashInput}
                      onChange={(event) =>
                        setCashInput(event.target.value.replace(/[^\d.]/g, ""))
                      }
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label>Cambio</Label>
                    <div className="flex h-9 items-center rounded-md border px-3 text-sm tabular-nums">
                      {money(change)}
                    </div>
                  </div>
                </div>
              ) : null}

              {method === "MERCADO_PAGO_POINT" ? (
                <div className="flex flex-col gap-2">
                  <Label>Terminal</Label>
                  <Select
                    value={terminalId}
                    onValueChange={(value) => setTerminalId(value ?? "")}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona una terminal" />
                    </SelectTrigger>
                    <SelectContent>
                      {terminals.map((terminal) => (
                        <SelectItem key={terminal.id} value={terminal.id}>
                          {terminal.name ??
                            `Terminal ${terminal.id.slice(-4)}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}

              {method === "CARD" || method === "TRANSFER" ? (
                <div className="flex flex-col gap-2">
                  <Label htmlFor="group-reference">Referencia</Label>
                  <Input
                    id="group-reference"
                    value={referenceInput}
                    maxLength={120}
                    placeholder="Autorización o voucher"
                    onChange={(event) => setReferenceInput(event.target.value)}
                  />
                </div>
              ) : null}

              <Separator />

              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Total con propina</span>
                <span className="font-semibold tabular-nums">
                  {money(charged)}
                </span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="border-t px-6 py-4">
          {done ? (
            <Button type="button" onClick={onDone}>
              Cerrar
            </Button>
          ) : pendingManual || remotePending ? (
            <Button type="button" variant="outline" onClick={onClose}>
              Cerrar
            </Button>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancelar
              </Button>
              {canConfirm &&
              method !== "MERCADO_PAGO_POINT" &&
              method !== "MERCADO_PAGO_LINK" ? (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || balance <= 0}
                  onClick={() => void handleCharge(false)}
                >
                  Solo registrar
                </Button>
              ) : null}
              <Button
                type="button"
                disabled={busy || balance <= 0}
                onClick={() =>
                  void handleCharge(
                    canConfirm &&
                      method !== "MERCADO_PAGO_POINT" &&
                      method !== "MERCADO_PAGO_LINK"
                  )
                }
              >
                {busy ? <Loader2Icon className="animate-spin" /> : null}
                {method === "MERCADO_PAGO_POINT"
                  ? "Enviar a terminal"
                  : method === "MERCADO_PAGO_LINK"
                    ? "Generar link"
                    : canConfirm
                      ? "Cobrar todo"
                      : "Registrar cobro"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
