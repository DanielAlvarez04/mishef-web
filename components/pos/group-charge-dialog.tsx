"use client"

import * as React from "react"
import {
  ArrowLeftRightIcon,
  BanknoteIcon,
  CheckCircle2Icon,
  CopyIcon,
  CreditCardIcon,
  Link2Icon,
  Loader2Icon,
  ReceiptTextIcon,
  SmartphoneIcon,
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
  cancelOrderGroupSplits,
  cancelPaymentBatch,
  confirmPaymentBatch,
  createGroupLink,
  createGroupPointCharge,
  createOrderGroupSplits,
  getOrderGroupSplits,
  registerGroupPayment,
  syncGroupLink,
  syncGroupPointCharge,
  type OrderGroupSplitSummary,
  type PaymentBatchSummary,
} from "@/lib/order-groups"
import {
  PAYMENT_METHOD_LABELS,
  type OrderGroupOrderSummary,
  type OrderGroupSummary,
  type PaymentMethod,
} from "@/lib/orders"
import { cn } from "@/lib/utils"

const METHOD_ICONS: Record<PaymentMethod, typeof BanknoteIcon> = {
  CASH: BanknoteIcon,
  CARD: CreditCardIcon,
  TRANSFER: ArrowLeftRightIcon,
  MERCADO_PAGO_POINT: SmartphoneIcon,
  MERCADO_PAGO_LINK: Link2Icon,
}

type View = "SELECTOR" | "TOGETHER"
type SplitView = "COMBINED" | "BY_GUEST" | "EQUAL"

function accountTitle(order: OrderGroupOrderSummary) {
  const prefix = order.ticketNumber
    ? `Cuenta #${String(order.ticketNumber).padStart(3, "0")}`
    : "Cuenta"

  return order.tableNumber ? `${prefix} · Mesa ${order.tableNumber}` : prefix
}

export function GroupChargeDialog({
  group,
  mercadoPago,
  canConfirm,
  open,
  embedded = false,
  initialView = "SELECTOR",
  onClose,
  onDone,
  onRefresh,
  onChargeAccount,
  onBackToScope,
}: {
  group: OrderGroupSummary
  mercadoPago: MercadoPagoPointConfig
  canConfirm: boolean
  open: boolean
  /** Renderiza solo el contenido, dentro del diálogo de cobro del grupo. */
  embedded?: boolean
  initialView?: View
  onClose: () => void
  onDone: () => void
  onRefresh: () => void
  onChargeAccount: (orderId: string) => void
  onBackToScope?: () => void
}) {
  const money = useMoney()
  const terminals = mercadoPago.terminals.filter((terminal) =>
    isPdvTerminal(terminal)
  )
  const [view, setView] = React.useState<View>(initialView)
  const [splitView, setSplitView] = React.useState<SplitView>("COMBINED")
  const [splits, setSplits] = React.useState<OrderGroupSplitSummary[]>([])
  const [activeSplitId, setActiveSplitId] = React.useState<string | null>(null)
  const [equalParts, setEqualParts] = React.useState(2)
  const [splitsBusy, setSplitsBusy] = React.useState(false)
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
  const refreshRef = React.useRef(onRefresh)

  React.useEffect(() => {
    refreshRef.current = onRefresh
  }, [onRefresh])

  React.useEffect(() => {
    if (initialView !== "TOGETHER") return

    let cancelled = false

    getOrderGroupSplits(group.id).then((result) => {
      if (cancelled || !result.ok || !result.data) return

      setSplits(result.data)

      if (result.data[0]) {
        setSplitView(result.data[0].mode)
        if (result.data[0].mode === "EQUAL") {
          setEqualParts(result.data.length)
        }
        const next = result.data.find(
          (split) =>
            split.status !== "PAID" && split.remainingAmount > 0.004
        )
        setActiveSplitId(next?.id ?? null)
      }
    })

    return () => {
      cancelled = true
    }
  }, [group.id, initialView])

  const openOrders = group.orders.filter(
    (order) => order.status === "OPEN" && Number(order.balance) > 0
  )
  const groupBalance = Number(group.totals.balance)
  const activeSplit =
    splits.find((split) => split.id === activeSplitId) ??
    splits.find((split) => split.remainingAmount > split.pendingAmount) ??
    null
  const usingSplit = splitView !== "COMBINED" && Boolean(activeSplit)
  const payAmount = usingSplit
    ? Math.max(
        0,
        (activeSplit?.remainingAmount ?? 0) - (activeSplit?.pendingAmount ?? 0)
      )
    : groupBalance
  const allSplitsPaid =
    splitView !== "COMBINED" &&
    splits.length > 0 &&
    splits.every(
      (split) => split.status === "PAID" || split.remainingAmount <= 0.004
    )
  const tip = Number(tipInput) || 0
  const charged = payAmount + tip
  const cashReceived = Number(cashInput) || charged
  const change = Math.max(0, cashReceived - charged)
  const isProviderMethod =
    method === "MERCADO_PAGO_POINT" || method === "MERCADO_PAGO_LINK"
  const remotePending =
    batch?.status === "PENDING" &&
    (batch.method === "MERCADO_PAGO_POINT" ||
      batch.method === "MERCADO_PAGO_LINK")
  const pendingManual = batch?.status === "PENDING" && !isProviderMethod
  const done = usingSplit
    ? allSplitsPaid
    : batch?.status === "CONFIRMED"
  const batchId = batch?.id
  const batchMethod = batch?.method
  const batchStatus = batch?.status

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
      refreshRef.current()

      if (result.data.status === "CONFIRMED") {
        toast.success("Cobro confirmado")

        if (usingSplit) {
          const rows = await getOrderGroupSplits(group.id)

          if (!cancelled && rows.ok && rows.data) {
            setSplits(rows.data)
            const pending = rows.data.filter(
              (split) =>
                split.status !== "PAID" && split.remainingAmount > 0.004
            )

            if (pending.length > 0) {
              setActiveSplitId(pending[0].id)
              setBatch(null)
              setCashInput("")
              setReferenceInput("")
              setTipInput("")
              setLinkCopied(false)
            }
          }
        }
      } else if (
        result.data.status === "CANCELLED" ||
        result.data.status === "REFUNDED"
      ) {
        toast.error("El cobro no se completó")
      }
    }

    void sync()
    const timer = window.setInterval(() => void sync(), 3000)

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [batchId, batchMethod, batchStatus, group.id, open, usingSplit])

  const resetPaymentState = () => {
    setBatch(null)
    setBusy(false)
    setCashInput("")
    setReferenceInput("")
    setTipInput("")
    setLinkCopied(false)
  }

  const focusFirstPending = (rows: OrderGroupSplitSummary[]) => {
    const next = rows.find(
      (split) => split.status !== "PAID" && split.remainingAmount > 0.004
    )

    setActiveSplitId(next?.id ?? null)
  }

  const loadSplits = async () => {
    const result = await getOrderGroupSplits(group.id)

    if (!result.ok || !result.data) {
      toast.error(result.message ?? "No se pudo cargar la división")
      return null
    }

    setSplits(result.data)
    return result.data
  }

  const enterTogether = async () => {
    resetPaymentState()
    setView("TOGETHER")
    setSplitView("COMBINED")
    const rows = await loadSplits()

    if (rows && rows.length > 0) {
      setSplitView(rows[0].mode)
      if (rows[0].mode === "EQUAL") setEqualParts(rows.length)
      focusFirstPending(rows)
    }
  }

  const backToSelector = async () => {
    if (remotePending || pendingManual) {
      toast.info("Confirma o cancela el cobro antes de volver.")
      return
    }

    resetPaymentState()
    setView("SELECTOR")
    setSplits([])
    setActiveSplitId(null)
    setSplitView("COMBINED")
    await loadSplits()
  }

  const createSplits = async (
    mode: "BY_GUEST" | "EQUAL",
    parts?: number
  ) => {
    setSplitsBusy(true)

    try {
      const result = await createOrderGroupSplits(group.id, { mode, parts })

      if (!result.ok || !result.data) {
        toast.error(result.message ?? "No se pudo dividir el grupo")
        return
      }

      setSplits(result.data)
      setSplitView(mode)
      resetPaymentState()
      focusFirstPending(result.data)
      if (mode === "EQUAL") setEqualParts(result.data.length)
      toast.success(
        mode === "EQUAL"
          ? `Grupo dividido en ${result.data.length} partes`
          : `Grupo dividido en ${result.data.length} cuentas`
      )
    } finally {
      setSplitsBusy(false)
    }
  }

  const selectCombined = async () => {
    if (splits.length > 0) {
      const result = await cancelOrderGroupSplits(group.id)

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo cancelar la división")
        return
      }
    }

    setSplits([])
    setActiveSplitId(null)
    setSplitView("COMBINED")
    resetPaymentState()
  }

  const chooseSplitView = async (next: SplitView) => {
    if (next === "COMBINED") {
      await selectCombined()
      return
    }

    if (next === "EQUAL") {
      const existing = splits.find((split) => split.mode === "EQUAL")

      if (existing) {
        setSplitView("EQUAL")
        setEqualParts(splits.length)
        focusFirstPending(splits)
        return
      }

      await createSplits("EQUAL", equalParts)
      return
    }

    const existing = splits.find((split) => split.mode === "BY_GUEST")

    if (existing) {
      setSplitView("BY_GUEST")
      focusFirstPending(splits)
      return
    }

    await createSplits("BY_GUEST")
  }

  const resizeEqual = async (delta: number) => {
    const next = Math.min(20, Math.max(2, equalParts + delta))
    setEqualParts(next)

    if (
      splitView === "EQUAL" &&
      splits.length > 0 &&
      splits.every((split) => split.paidAmount <= 0.004)
    ) {
      await createSplits("EQUAL", next)
    }
  }

  const focusSplit = (split: OrderGroupSplitSummary) => {
    if (split.status === "PAID" || split.remainingAmount <= 0.004) return
    setActiveSplitId(split.id)
    resetPaymentState()
  }

  const selectAccount = async (orderId: string) => {
    if (splitsBusy) return

    setSplitsBusy(true)

    try {
      const result = await cancelOrderGroupSplits(group.id)

      if (!result.ok) {
        toast.error(
          result.message ??
            "Termina la división de «Todo junto» antes de cobrar por cuenta"
        )
        return
      }

      setSplits([])
      setActiveSplitId(null)
      setSplitView("COMBINED")
      onChargeAccount(orderId)
    } finally {
      setSplitsBusy(false)
    }
  }

  const chooseCardTarget = (target: "POINT" | "MANUAL") => {
    setMethod(
      target === "POINT" && terminals.length > 0
        ? "MERCADO_PAGO_POINT"
        : "CARD"
    )
  }

  const handleCharge = async (confirmPayment = true) => {
    if (busy || remotePending || payAmount <= 0) return

    if (method === "MERCADO_PAGO_POINT" && !terminalId) {
      toast.error("Selecciona una terminal")
      return
    }

    setBusy(true)

    try {
      const idempotencyKey = attemptKeyRef.current
      const groupSplitId = usingSplit ? activeSplit?.id : undefined

      if (method === "MERCADO_PAGO_POINT") {
        const result = await createGroupPointCharge(group.id, {
          amount: payAmount,
          groupSplitId,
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
          amount: payAmount,
          groupSplitId,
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
        method,
        amount: payAmount,
        groupSplitId,
        tipAmount: tip,
        cashReceived: method === "CASH" ? cashReceived : undefined,
        changeGiven: method === "CASH" ? change : undefined,
        reference: referenceInput.trim() || undefined,
        confirm: confirmPayment,
        idempotencyKey,
      })

      if (!result.ok || !result.data) {
        toast.error(result.message ?? "No se pudo cobrar")
        return
      }

      setBatch(result.data)
      toast.success(confirmPayment ? "Cobro realizado" : "Cobro registrado")
      onRefresh()

      if (usingSplit && confirmPayment) {
        const rows = await loadSplits()

        if (rows) {
          const pending = rows.filter(
            (split) => split.status !== "PAID" && split.remainingAmount > 0.004
          )

          if (pending.length > 0) {
            focusFirstPending(rows)
            setBatch(null)
            resetPaymentState()
          }
        }
      }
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
      toast.success("Cobro confirmado")
      onRefresh()

      if (usingSplit) {
        const rows = await loadSplits()

        if (rows) {
          const pending = rows.filter(
            (split) => split.status !== "PAID" && split.remainingAmount > 0.004
          )

          if (pending.length > 0) {
            focusFirstPending(rows)
            resetPaymentState()
          }
        }
      }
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

      if (usingSplit) {
        const rows = await loadSplits()
        if (rows) focusFirstPending(rows)
      }
    } finally {
      setBusy(false)
    }
  }

  const handleCancelPending = async () => {
    if (!batch) return

    setBusy(true)

    try {
      const result = await cancelPaymentBatch(batch.id, "Cancelado desde el POS")

      if (!result.ok || !result.data) {
        toast.error(result.message ?? "No se pudo cancelar el cobro")
        return
      }

      setBatch(null)
      toast.success("Cobro cancelado")
      onRefresh()

      if (usingSplit) {
        const rows = await loadSplits()
        if (rows) focusFirstPending(rows)
      }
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

  const renderSelector = () => (
    <div className="flex flex-col gap-3">
      <Button
        type="button"
        variant="outline"
        className="h-auto w-full justify-start gap-3 py-4 text-left"
        disabled={groupBalance <= 0}
        onClick={() => void enterTogether()}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Link2Icon />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Todo junto</span>
          <span className="block text-xs text-muted-foreground">
            {openOrders.length} cuenta{openOrders.length === 1 ? "" : "s"} ·{" "}
            {money(groupBalance)} pendientes
          </span>
        </span>
      </Button>

      <div className="flex flex-col gap-2">
        {group.orders.map((order) => {
          const balance = Number(order.balance)
          const paid = order.status === "CLOSED" || balance <= 0.004
          const cancelled = order.status === "CANCELLED"
          const diners = order.guests || order.partySize

          return (
            <Button
              key={order.id}
              type="button"
              variant="outline"
              className="h-auto w-full justify-start gap-3 py-3 text-left"
              disabled={
                paid || cancelled || order.status !== "OPEN" || splitsBusy
              }
              onClick={() => void selectAccount(order.id)}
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
  )

  const renderTogether = () => {
    if (done) {
      return (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <CheckCircle2Icon className="size-12 text-emerald-600" />
          <p className="text-lg font-semibold">Grupo cobrado</p>
          <p className="text-sm text-muted-foreground">
            {usingSplit
              ? "Todas las partes quedaron pagadas."
              : money(groupBalance)}
          </p>
        </div>
      )
    }

    if (pendingManual || remotePending) {
      return (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3 rounded-lg border bg-secondary/40 p-4">
            {remotePending ? (
              <Loader2Icon className="size-5 animate-spin text-primary" />
            ) : (
              <ReceiptTextIcon className="size-5 text-muted-foreground" />
            )}
            <div className="min-w-0">
              <p className="font-medium">
                {remotePending
                  ? batch?.method === "MERCADO_PAGO_POINT"
                    ? "Esperando la terminal"
                    : "Esperando el pago del link"
                  : "Cobro registrado"}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {remotePending
                  ? batch?.providerStatusDetail ??
                    batch?.providerStatus ??
                    "Pendiente"
                  : "Pendiente de confirmar"}
              </p>
            </div>
          </div>

          {batch?.providerCheckoutUrl ? (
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
                <span>{accountTitle(order)}</span>
                <span className="tabular-nums">
                  {money(Number(order.balance))}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            {remotePending ? (
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                disabled={busy}
                onClick={() => void handleCancelRemote()}
              >
                Cancelar cobro
              </Button>
            ) : (
              <>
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
              </>
            )}
          </div>
        </div>
      )
    }

    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={splitView === "COMBINED" ? "default" : "outline"}
            disabled={splitsBusy}
            onClick={() => void chooseSplitView("COMBINED")}
          >
            Cuenta completa
          </Button>
          <Button
            type="button"
            size="sm"
            variant={splitView === "BY_GUEST" ? "default" : "outline"}
            disabled={splitsBusy}
            onClick={() => void chooseSplitView("BY_GUEST")}
          >
            Por cliente
          </Button>
          <Button
            type="button"
            size="sm"
            variant={splitView === "EQUAL" ? "default" : "outline"}
            disabled={splitsBusy}
            onClick={() => void chooseSplitView("EQUAL")}
          >
            Partes iguales
          </Button>
        </div>

        {splitView === "EQUAL" ? (
          <div className="flex items-center gap-2">
            <Label className="text-xs text-muted-foreground">Partes</Label>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={
                equalParts <= 2 ||
                splitsBusy ||
                splits.some(
                  (split) =>
                    split.paidAmount > 0.004 || split.pendingAmount > 0.004
                )
              }
              onClick={() => void resizeEqual(-1)}
            >
              −
            </Button>
            <span className="w-8 text-center text-sm font-semibold tabular-nums">
              {equalParts}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={
                equalParts >= 20 ||
                splitsBusy ||
                splits.some(
                  (split) =>
                    split.paidAmount > 0.004 || split.pendingAmount > 0.004
                )
              }
              onClick={() => void resizeEqual(1)}
            >
              +
            </Button>
          </div>
        ) : null}

        {splits.length > 0 ? (
          <div className="scroll-fade-x no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
            {splits.map((split) => {
              const paid =
                split.status === "PAID" || split.remainingAmount <= 0.004
              const active = split.id === activeSplit?.id

              return (
                <Button
                  key={split.id}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  className="shrink-0"
                  disabled={paid}
                  onClick={() => focusSplit(split)}
                >
                  {paid ? <CheckCircle2Icon /> : null}
                  {split.label ?? "Parte"}
                  <span
                    className={cn(
                      "text-[10px]",
                      active
                        ? "text-primary-foreground/80"
                        : "text-muted-foreground"
                    )}
                  >
                    {paid ? "Pagada" : money(split.remainingAmount)}
                  </span>
                </Button>
              )
            })}
          </div>
        ) : null}

        {splitView !== "COMBINED" && splits.length > 0 && !activeSplit ? (
          <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
            Todas las partes están pagadas.
          </p>
        ) : null}

        {usingSplit && activeSplit ? (
          <div className="rounded-lg border bg-secondary/30 p-3">
            <div className="flex items-center justify-between">
              <span className="font-medium">
                {activeSplit.label ?? "Parte"}
              </span>
              <span className="font-semibold tabular-nums">
                {money(payAmount)}
              </span>
            </div>
            {activeSplit.pendingAmount > 0 ? (
              <p className="mt-1 text-xs text-amber-600">
                {money(activeSplit.pendingAmount)} por confirmar
              </p>
            ) : null}
          </div>
        ) : (
          <div className="rounded-lg border">
            {group.orders.map((order) => (
              <div
                key={order.id}
                className="flex items-center justify-between border-b px-3 py-2 text-sm last:border-b-0"
              >
                <span>{accountTitle(order)}</span>
                <span className="tabular-nums">
                  {money(Number(order.balance))}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between bg-secondary/40 px-3 py-2 font-semibold">
              <span>Total</span>
              <span className="tabular-nums">{money(groupBalance)}</span>
            </div>
          </div>
        )}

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
                  (card.target === "POINT" &&
                    method === "MERCADO_PAGO_POINT")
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
                    {terminal.name ?? `Terminal ${terminal.id.slice(-4)}`}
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
          <span className="font-semibold tabular-nums">{money(charged)}</span>
        </div>
      </div>
    )
  }

  return (
    <DialogShell
      embedded={embedded}
      open={open}
      onOpenChange={(next) => {
        if (next) return
        if (remotePending || pendingManual) {
          toast.info("Confirma o cancela el cobro antes de salir.")
          return
        }
        onClose()
      }}
    >
        <DialogHeader className="border-b px-6 py-4">
          <div className="flex items-center gap-2">
            {view === "TOGETHER" ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Volver al selector"
                onClick={() => {
                  if (remotePending || pendingManual) {
                    toast.info(
                      "Confirma o cancela el cobro antes de volver."
                    )
                    return
                  }

                  if (onBackToScope) {
                    onBackToScope()
                  } else {
                    void backToSelector()
                  }
                }}
              >
                <ArrowLeftRightIcon className="rotate-180" />
              </Button>
            ) : null}
            <div className="min-w-0">
              <DialogTitle>
                {view === "SELECTOR" ? "Cobrar" : "Todo junto"}
              </DialogTitle>
              <DialogDescription className="truncate">
                {view === "SELECTOR"
                  ? `${group.label} · ${money(groupBalance)} pendientes`
                  : usingSplit
                    ? `${activeSplit?.label ?? "Parte"} · ${money(payAmount)}`
                    : `${group.label} · ${money(groupBalance)}`}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="scroll-fade-y no-scrollbar min-h-0 flex-1 overflow-y-auto px-6 py-4">
          {view === "SELECTOR" ? renderSelector() : renderTogether()}
        </div>

        <DialogFooter className="border-t px-6 py-4">
          {view === "SELECTOR" ? (
            <Button type="button" variant="outline" onClick={onClose}>
              Cerrar
            </Button>
          ) : done ? (
            <Button type="button" onClick={onDone}>
              Cerrar
            </Button>
          ) : pendingManual ? (
            <p className="text-xs text-muted-foreground">
              Confirma o cancela el cobro para continuar.
            </p>
          ) : remotePending ? (
            <Button type="button" variant="outline" disabled>
              Esperando cobro…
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
                  disabled={busy || payAmount <= 0}
                  onClick={() => void handleCharge(false)}
                >
                  Solo registrar
                </Button>
              ) : null}
              <Button
                type="button"
                disabled={busy || payAmount <= 0}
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
                      ? "Cobrar"
                      : "Registrar cobro"}
              </Button>
            </>
          )}
        </DialogFooter>
    </DialogShell>
  )
}
