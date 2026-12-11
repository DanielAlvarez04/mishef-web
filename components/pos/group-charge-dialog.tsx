"use client"

import * as React from "react"
import {
  ArrowLeftIcon,
  ArrowLeftRightIcon,
  BanknoteIcon,
  CheckCircle2Icon,
  CopyIcon,
  GiftIcon,
  CreditCardIcon,
  Link2Icon,
  Loader2Icon,
  LockIcon,
  ReceiptTextIcon,
  SmartphoneIcon,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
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
import { ChargeStepNav } from "@/components/pos/charge-step-nav"
import { jalapenoChipClass } from "@/lib/chips"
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
  CASHBACK: GiftIcon,
}

type Step = "review" | "payment" | "close"
type SplitView = "COMBINED" | "BY_GUEST" | "EQUAL"

const STEPS: Array<{ id: Step; label: string; icon: typeof BanknoteIcon }> = [
  { id: "review", label: "Repaso", icon: ReceiptTextIcon },
  { id: "payment", label: "Pago", icon: CreditCardIcon },
  { id: "close", label: "Cierre", icon: LockIcon },
]

function accountTitle(order: OrderGroupOrderSummary) {
  const prefix = order.ticketNumber
    ? `Cuenta #${String(order.ticketNumber).padStart(3, "0")}`
    : "Cuenta"

  return order.tableNumber ? `${prefix} · Mesa ${order.tableNumber}` : prefix
}

/** Cobro de «Todo junto»: Repaso → Pago → Cierre. */
export function GroupChargeDialog({
  group,
  mercadoPago,
  canConfirm,
  open,
  embedded = false,
  onClose,
  onDone,
  onRefresh,
  onBackToScope,
}: {
  group: OrderGroupSummary
  mercadoPago: MercadoPagoPointConfig
  canConfirm: boolean
  open: boolean
  /** Renderiza solo el contenido, dentro del diálogo de cobro del grupo. */
  embedded?: boolean
  onClose: () => void
  onDone: () => void
  onRefresh: () => void
  onBackToScope?: () => void
}) {
  const money = useMoney()
  const terminals = mercadoPago.terminals.filter((terminal) =>
    isPdvTerminal(terminal)
  )
  const [step, setStep] = React.useState<Step>("review")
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
  const attemptKeyRef = React.useRef<{ key: string; target: string } | null>(
    null
  )
  const refreshRef = React.useRef(onRefresh)

  React.useEffect(() => {
    refreshRef.current = onRefresh
  }, [onRefresh])

  React.useEffect(() => {
    let cancelled = false

    getOrderGroupSplits(group.id).then((result) => {
      if (cancelled || !result.ok || !result.data || result.data.length === 0) {
        return
      }

      setSplits(result.data)
      setSplitView(result.data[0].mode)
      if (result.data[0].mode === "EQUAL") {
        setEqualParts(result.data.length)
      }
      const next = result.data.find(
        (split) => split.status !== "PAID" && split.remainingAmount > 0.004
      )
      setActiveSplitId(next?.id ?? null)
    })

    return () => {
      cancelled = true
    }
  }, [group.id])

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
  const splitsFinished =
    splitView !== "COMBINED" && splits.length > 0 && !activeSplit
  const tip = Math.max(Number(tipInput) || 0, 0)
  const charged = payAmount + tip
  const cashEntered = Math.max(Number(cashInput) || 0, 0)
  const cashReceived = cashEntered || charged
  const change = Math.max(0, cashReceived - charged)
  const cashChangeBeforeTip = Math.max(
    0,
    Math.round((cashEntered - payAmount) * 100) / 100
  )
  const isProviderMethod =
    method === "MERCADO_PAGO_POINT" || method === "MERCADO_PAGO_LINK"
  const remotePending =
    batch?.status === "PENDING" &&
    (batch.method === "MERCADO_PAGO_POINT" ||
      batch.method === "MERCADO_PAGO_LINK")
  const pendingManual = batch?.status === "PENDING" && !isProviderMethod
  const done = allSplitsPaid || batch?.status === "CONFIRMED"
  const batchId = batch?.id
  const batchMethod = batch?.method
  const batchStatus = batch?.status
  const successAmount = batch
    ? Number(batch.amount) + Number(batch.tipAmount ?? 0)
    : groupBalance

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
              setStep("review")
            } else {
              setStep("close")
            }
          }
        } else {
          setStep("close")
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
      setStep("review")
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
    setStep("review")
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

  const chooseCardTarget = (target: "POINT" | "MANUAL") => {
    const next =
      target === "POINT" && terminals.length > 0
        ? "MERCADO_PAGO_POINT"
        : "CARD"

    if (next === "MERCADO_PAGO_POINT") {
      // La propina se captura en la terminal, no en la app.
      setTipInput("")
    }

    setMethod(next)
  }

  const useCashChangeAsTip = () => {
    if (method !== "CASH" || cashChangeBeforeTip <= 0) return

    setTipInput(cashChangeBeforeTip.toFixed(2))
  }

  const goBack = () => {
    if (remotePending || pendingManual) {
      toast.info("Confirma o cancela el cobro antes de volver.")
      return
    }

    if (step === "payment") {
      setStep("review")
      return
    }

    if (onBackToScope) {
      onBackToScope()
    } else {
      onClose()
    }
  }

  const clearAttemptKey = () => {
    attemptKeyRef.current = null
  }

  /**
   * Una clave por intento y objetivo: un reintento tras un fallo de red
   * reutiliza la clave, pero cobrar otra parte o cambiar el importe usa una
   * clave nueva.
   */
  const paymentKey = (target: string) => {
    if (attemptKeyRef.current?.target !== target) {
      attemptKeyRef.current = { key: crypto.randomUUID(), target }
    }

    return attemptKeyRef.current.key
  }

  const releaseFailedAttempt = (result: {
    network?: boolean
    status?: number
  }) => {
    if (!result.network && (result.status ?? 0) < 500) {
      clearAttemptKey()
    }
  }

  const handleCharge = async (confirmPayment = true) => {
    if (busy || remotePending || payAmount <= 0) return

    if (method === "MERCADO_PAGO_POINT" && !terminalId) {
      toast.error("Selecciona una terminal")
      return
    }

    setBusy(true)

    try {
      const splitTarget = usingSplit ? (activeSplit?.id ?? "split") : "combined"
      const idempotencyKey = paymentKey(
        `${method}:${splitTarget}:${payAmount.toFixed(2)}`
      )
      const groupSplitId = usingSplit ? activeSplit?.id : undefined

      if (method === "MERCADO_PAGO_POINT") {
        const result = await createGroupPointCharge(group.id, {
          amount: payAmount,
          groupSplitId,
          terminalId,
          idempotencyKey,
        })

        if (!result.ok || !result.data) {
          releaseFailedAttempt(result)
          toast.error(result.message ?? "No se pudo enviar a la terminal")
          return
        }

        clearAttemptKey()
        setBatch(result.data)
        setStep("close")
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
          releaseFailedAttempt(result)
          toast.error(result.message ?? "No se pudo crear el link")
          return
        }

        clearAttemptKey()
        setBatch(result.data)
        setStep("close")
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
        releaseFailedAttempt(result)
        toast.error(result.message ?? "No se pudo cobrar")
        return
      }

      clearAttemptKey()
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
            resetPaymentState()
            setStep("review")
            return
          }
        }
      }

      setStep("close")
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
            setStep("review")
            return
          }
        }
      }

      setStep("close")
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

      clearAttemptKey()
      setBatch(result.data)
      setStep("payment")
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

      clearAttemptKey()
      setBatch(null)
      setStep("payment")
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

  const canEnterStep = (id: string) => {
    if (busy || splitsBusy) return id === step
    if (remotePending || pendingManual) return id === "close"
    if (id === "review") return true
    if (id === "payment") {
      return (
        !allSplitsPaid &&
        !splitsFinished &&
        payAmount > 0.004 &&
        (splitView === "COMBINED" || Boolean(activeSplit))
      )
    }
    if (id === "close") return Boolean(done || pendingManual || remotePending)

    return false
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

  const modeButtonClass = (active: boolean) =>
    cn(
      "border",
      active
        ? "border-chart-2/60 bg-chart-2/10 text-chart-2 hover:bg-chart-2/20 hover:text-chart-2"
        : "border-muted-foreground/30 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
    )

  const renderReview = () => (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-3">
        <Button
          type="button"
          variant="outline"
          className={modeButtonClass(splitView === "COMBINED")}
          onClick={() => void chooseSplitView("COMBINED")}
          disabled={splitsBusy || remotePending}
        >
          Cuenta completa
        </Button>
        <Button
          type="button"
          variant="outline"
          className={modeButtonClass(splitView === "BY_GUEST")}
          onClick={() => void chooseSplitView("BY_GUEST")}
          disabled={splitsBusy || remotePending}
        >
          Por cliente
        </Button>
        <Button
          type="button"
          variant="outline"
          className={cn(
            "col-span-2 min-[480px]:col-span-1",
            modeButtonClass(splitView === "EQUAL")
          )}
          onClick={() => void chooseSplitView("EQUAL")}
          disabled={splitsBusy || remotePending}
        >
          Partes iguales
        </Button>
      </div>

      {splitView === "EQUAL" && splits.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">
            Número de partes
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Quitar una parte"
            onClick={() => void resizeEqual(-1)}
            disabled={
              equalParts <= 2 ||
              splitsBusy ||
              splits.some(
                (split) =>
                  split.paidAmount > 0.004 || split.pendingAmount > 0.004
              )
            }
          >
            −
          </Button>
          <span className="w-6 text-center text-sm font-medium tabular-nums">
            {equalParts}
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Agregar una parte"
            onClick={() => void resizeEqual(1)}
            disabled={
              equalParts >= 20 ||
              splitsBusy ||
              splits.some(
                (split) =>
                  split.paidAmount > 0.004 || split.pendingAmount > 0.004
              )
            }
          >
            +
          </Button>
        </div>
      ) : null}

      {splitView !== "COMBINED" && splits.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {splits.map((split) => (
            <Button
              key={split.id}
              type="button"
              variant="outline"
              size="sm"
              className={jalapenoChipClass(split.id === activeSplit?.id)}
              aria-pressed={split.id === activeSplit?.id}
              onClick={() => focusSplit(split)}
            >
              {split.status === "PAID" ? (
                <CheckCircle2Icon className="size-3.5" />
              ) : null}
              {split.label ?? "Parte"}
            </Button>
          ))}
        </div>
      ) : null}

      {usingSplit && activeSplit ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
          <div className="min-w-0">
            <p className="font-medium">{activeSplit.label ?? "Parte"}</p>
            <p className="text-xs text-muted-foreground">
              {money(activeSplit.paidAmount)} de{" "}
              {money(activeSplit.expectedAmount)}
              {activeSplit.remainingAmount > 0
                ? ` · faltan ${money(activeSplit.remainingAmount)}`
                : " · pagada"}
            </p>
          </div>
          <Badge
            variant={activeSplit.status === "PAID" ? "secondary" : "outline"}
          >
            {activeSplit.status === "PAID"
              ? "Pagada"
              : activeSplit.remainingAmount <= 0 &&
                  activeSplit.pendingAmount > 0
                ? "Por confirmar"
                : "Pendiente"}
          </Badge>
        </div>
      ) : splitsFinished || allSplitsPaid ? (
        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          Todas las partes están pagadas.
        </p>
      ) : (
        <div className="rounded-lg border">
          {group.orders.map((order) => (
            <div
              key={order.id}
              className="flex items-center justify-between border-b px-3 py-2 text-sm last:border-b-0"
            >
              <span className="min-w-0 truncate">{accountTitle(order)}</span>
              <span className="shrink-0 tabular-nums">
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

      {splitView === "EQUAL" ? (
        <p className="text-xs text-muted-foreground">
          Parte igual del grupo. No se desglosan artículos por persona.
        </p>
      ) : null}
    </div>
  )

  const renderPayment = () => (
    <div className="flex flex-col gap-4">
      {activeSplit ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2 text-sm">
          <span>
            Cobrando <strong>{activeSplit.label ?? "parte"}</strong>
          </span>
          <span className="text-muted-foreground tabular-nums">
            {payAmount > 0.004 ? `Faltan ${money(payAmount)}` : "Pagada"}
          </span>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        {cards.map((card) => {
          const active =
            card.id === "CARD"
              ? card.target === "POINT"
                ? method === "MERCADO_PAGO_POINT"
                : method === "CARD"
              : method === card.id
          const Icon = METHOD_ICONS[card.id]

          return (
            <button
              key={`${card.id}-${card.target ?? "default"}`}
              type="button"
              aria-pressed={active}
              onClick={() => {
                if (card.id === "CARD" && card.target) {
                  chooseCardTarget(card.target)
                } else {
                  setMethod(card.id)
                }
              }}
              className={cn(
                "flex items-center gap-2 rounded-lg border p-3 text-left text-sm transition-colors",
                active
                  ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                  : "bg-card hover:bg-muted/50"
              )}
            >
              <Icon
                className={cn(
                  "size-4",
                  active ? "text-primary" : "text-muted-foreground"
                )}
              />
              <span className="font-medium">
                {card.id === "CARD" && card.target === "POINT"
                  ? "Terminal Point"
                  : card.id === "CARD"
                    ? "Tarjeta manual"
                    : PAYMENT_METHOD_LABELS[card.id]}
              </span>
            </button>
          )
        })}
      </div>

      {method === "CASH" ? (
        <div className="grid grid-cols-2 gap-2 min-[420px]:grid-cols-3">
          <div className="flex flex-col gap-2">
            <Label>Importe</Label>
            <div className="flex h-9 items-center rounded-md border bg-muted/30 px-3 text-sm tabular-nums">
              {money(payAmount)}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="group-cash">Efectivo recibido</Label>
            <Input
              id="group-cash"
              type="number"
              inputMode="decimal"
              min="0"
              placeholder={charged.toFixed(2)}
              value={cashInput}
              onChange={(event) =>
                setCashInput(event.target.value.replace(/[^\d.]/g, ""))
              }
            />
          </div>
          <div className="col-span-2 flex flex-col gap-2 min-[420px]:col-span-1">
            <Label>Cambio</Label>
            <div className="flex h-9 items-center rounded-md border px-3 text-sm tabular-nums">
              {cashInput
                ? cashEntered >= charged
                  ? money(change)
                  : "Falta efectivo"
                : "—"}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <Label>Importe</Label>
          <div className="flex h-9 items-center rounded-md border bg-muted/30 px-3 text-sm tabular-nums">
            {money(payAmount)}
          </div>
        </div>
      )}

      {method !== "MERCADO_PAGO_POINT" ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-end gap-2">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Label htmlFor="group-tip">Propina</Label>
              <Input
                id="group-tip"
                type="number"
                inputMode="decimal"
                min="0"
                placeholder="0.00"
                value={tipInput}
                onChange={(event) =>
                  setTipInput(event.target.value.replace(/[^\d.]/g, ""))
                }
              />
            </div>
            {method === "CASH" ? (
              <Button
                type="button"
                variant="outline"
                className="shrink-0"
                disabled={cashChangeBeforeTip <= 0}
                onClick={useCashChangeAsTip}
              >
                <span className="sm:hidden">Usar cambio</span>
                <span className="hidden sm:inline">
                  Usar cambio como propina
                </span>
              </Button>
            ) : null}
          </div>

          <div className="grid grid-cols-4 gap-2">
            {[0, 10, 15, 20].map((percent) => {
              const suggested =
                percent === 0 ? 0 : Math.round(payAmount * percent) / 100
              const active =
                percent === 0
                  ? tip === 0
                  : Math.abs(tip - suggested) < 0.005

              return (
                <button
                  key={percent}
                  type="button"
                  aria-pressed={active}
                  disabled={payAmount <= 0}
                  onClick={() =>
                    setTipInput(percent === 0 ? "" : suggested.toFixed(2))
                  }
                  className={cn(
                    "flex flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1.5 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                    active
                      ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                      : "bg-card hover:bg-muted/50"
                  )}
                >
                  <span className="font-medium">
                    {percent === 0 ? "Sin propina" : `${percent}%`}
                  </span>
                  {percent > 0 ? (
                    <span className="text-[10px] text-muted-foreground tabular-nums">
                      {money(suggested)}
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>

          <div className="flex items-center justify-between rounded-lg border bg-secondary/30 px-3 py-2 text-sm">
            <span className="text-muted-foreground">Total a cobrar</span>
            <span className="font-semibold tabular-nums">{money(charged)}</span>
          </div>

          {tip > 0 ? (
            <p className="text-xs text-muted-foreground">
              Importe {money(payAmount)} + propina {money(tip)}.
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between rounded-lg border bg-secondary/30 px-3 py-2 text-sm">
            <span className="text-muted-foreground">Total a cobrar</span>
            <span className="font-semibold tabular-nums">
              {money(payAmount)}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            La propina se captura en la terminal.
          </p>
        </>
      )}

      {method === "MERCADO_PAGO_POINT" ? (
        <div className="flex flex-col gap-2">
          <Label>Terminal</Label>
          <Select
            value={terminalId}
            onValueChange={(value) => setTerminalId(value ?? "")}
            items={terminals.map((terminal) => ({
              value: terminal.id,
              label: terminal.name ?? "Terminal Point",
            }))}
          >
            <SelectTrigger className="w-full" aria-label="Terminal Point">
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

      {!canConfirm && !isProviderMethod ? (
        <p className="text-xs text-muted-foreground">
          Tu rol puede registrar pagos; caja o administración los confirma.
        </p>
      ) : null}
    </div>
  )

  const renderClose = () => {
    if (done) {
      return (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <CheckCircle2Icon className="size-12 text-emerald-600" />
          <p className="text-lg font-semibold">Grupo cobrado</p>
          <p className="text-sm text-muted-foreground">
            {allSplitsPaid
              ? "Todas las partes quedaron pagadas."
              : `Se cobraron ${money(successAmount)}.`}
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
            <span className="ml-auto shrink-0 text-sm font-semibold tabular-nums">
              {money(
                Number(batch?.amount ?? 0) + Number(batch?.tipAmount ?? 0)
              )}
            </span>
          </div>

          {batch?.providerCheckoutUrl ? (
            <div className="flex flex-col gap-2">
              <Label>Link de pago</Label>
              <div className="flex gap-2">
                <Input readOnly value={batch.providerCheckoutUrl} />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Copiar link de pago"
                  onClick={() => void copyLink()}
                >
                  {linkCopied ? <CheckCircle2Icon /> : <CopyIcon />}
                </Button>
              </div>
            </div>
          ) : null}

          {activeSplit ? (
            <p className="text-sm">
              Parte: <strong>{activeSplit.label ?? "Parte"}</strong>
            </p>
          ) : null}

          <div className="rounded-lg border">
            {group.orders.map((order) => (
              <div
                key={order.id}
                className="flex items-center justify-between border-b px-3 py-2 text-sm last:border-b-0"
              >
                <span className="min-w-0 truncate">{accountTitle(order)}</span>
                <span className="shrink-0 tabular-nums">
                  {money(Number(order.balance))}
                </span>
              </div>
            ))}
          </div>
        </div>
      )
    }

    return (
      <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
        El cobro aún no está confirmado. Vuelve al paso de pago para
        completarlo.
      </p>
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
      <div className="scroll-fade-y no-scrollbar min-h-0 flex-1 overflow-y-auto p-6">
        <div className="flex flex-col gap-6">
          <DialogHeader>
            <div className="flex items-center gap-2">
              {step !== "close" ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={
                    step === "review" ? "Volver al selector" : "Atrás"
                  }
                  onClick={goBack}
                >
                  <ArrowLeftIcon />
                </Button>
              ) : null}
              <div className="min-w-0">
                <DialogTitle>
                  {step === "review"
                    ? "Todo junto"
                    : step === "payment"
                      ? "Pago · Todo junto"
                      : "Cierre · Todo junto"}
                </DialogTitle>
                <DialogDescription className="truncate">
                  {step === "review"
                    ? `${group.label} · ${money(groupBalance)} pendientes`
                    : step === "payment"
                      ? usingSplit
                        ? `${activeSplit?.label ?? "Parte"} · ${money(payAmount)}`
                        : `${group.label} · ${money(payAmount)}`
                      : done
                        ? "Grupo cobrado"
                        : "Confirma el pago para cerrar el grupo."}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <ChargeStepNav
            steps={STEPS}
            activeId={step}
            onSelect={(id) => setStep(id as Step)}
            canSelect={canEnterStep}
            ariaLabel="Progreso del cobro del grupo"
          />

          {step === "review"
            ? renderReview()
            : step === "payment"
              ? renderPayment()
              : renderClose()}
        </div>
      </div>

      <DialogFooter className="mx-0 mb-0 shrink-0 flex-wrap rounded-none">
        {step === "review" ? (
          <>
            <Button type="button" variant="outline" onClick={goBack}>
              Atrás
            </Button>
            <Button
              type="button"
              disabled={splitsBusy}
              onClick={() => {
                if (allSplitsPaid || splitsFinished) {
                  setStep("close")
                  return
                }

                setStep("payment")
              }}
            >
              {allSplitsPaid || splitsFinished ? "Ver cierre" : "Continuar"}
            </Button>
          </>
        ) : step === "payment" ? (
          <>
            <Button type="button" variant="outline" onClick={goBack}>
              Atrás
            </Button>
            {canConfirm && !isProviderMethod ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy || payAmount <= 0}
                onClick={() => void handleCharge(false)}
              >
                Solo registrar
              </Button>
            ) : null}
            <Button
              type="button"
              disabled={busy || payAmount <= 0}
              onClick={() => void handleCharge(canConfirm && !isProviderMethod)}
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
        ) : done ? (
          <Button type="button" onClick={onDone}>
            Cerrar
          </Button>
        ) : pendingManual ? (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void handleCancelPending()}
            >
              Cancelar cobro
            </Button>
            {canConfirm ? (
              <Button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmBatch()}
              >
                {busy ? <Loader2Icon className="animate-spin" /> : null}
                Confirmar cobro
              </Button>
            ) : null}
          </>
        ) : remotePending ? (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => void handleCancelRemote()}
          >
            {busy ? <Loader2Icon className="animate-spin" /> : null}
            Cancelar cobro
          </Button>
        ) : (
          <Button type="button" onClick={() => setStep("payment")}>
            Volver al pago
          </Button>
        )}
      </DialogFooter>
    </DialogShell>
  )
}
