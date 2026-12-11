"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowRightLeftIcon,
  CameraIcon,
  ChevronDownIcon,
  DownloadIcon,
  PlusIcon,
  PrinterIcon,
  ReceiptTextIcon,
  ShoppingBasketIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from "lucide-react"
import { toast } from "sonner"
import type { DateRange } from "react-day-picker"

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
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { DateRangePicker, type DateRangePreset } from "@/components/ui/date-picker"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import { usePersistentTab } from "@/hooks/use-persistent-tab"
import { useFeature } from "@/components/features-provider"
import { TicketCapture } from "@/components/purchases/ticket-capture"
import { PurchaseDialog } from "@/components/purchases/purchase-dialog"
import { PurchaseReviewDialog } from "@/components/purchases/purchase-review-dialog"
import { useMoney } from "@/lib/currency"
import { toISODate, toLocalDate, todayISO } from "@/lib/date"
import { waitForPurchaseReady } from "@/lib/purchase-polling"
import {
  FINANCE_ACCOUNT_LABELS,
  FINANCE_GROUP_LABELS,
  FINANCE_STATUS_LABELS,
  financeStatusVariant,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceEntry,
  type FinanceReceipt,
  type FinanceSummary,
} from "@/lib/finance"
import type {
  PurchaseIngredient,
  PurchaseListItem,
  Supplier,
} from "@/lib/purchases"

import { voidFinanceEntry } from "@/app/(app)/finance/actions"
import {
  FinanceExpensesTable,
  type ExpenseSource,
} from "./finance-expenses-table"
import { FinanceAccountDialog, FinanceCategoryDialog } from "./finance-config-dialogs"
import { FinanceEntryDialog } from "./finance-entry-dialog"
import { FinanceReceiptDialog } from "./finance-receipt-dialog"
import { FinanceTransferDialog } from "./finance-transfer-dialog"

const TABS = [
  "resumen",
  "movimientos",
  "gastos",
  "ingresos",
  "caja",
  "reportes",
  "configuracion",
] as const

type FinanceTab = (typeof TABS)[number]

const dateFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})

function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date)
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`
}

function todayStart(): Date {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  return date
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function endOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0)
}

function daysAgo(days: number): Date {
  const date = todayStart()
  date.setDate(date.getDate() - (days - 1))
  return date
}

function MetricCard({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string
  value: string
  hint?: string
  tone?: "default" | "positive" | "negative" | "warning"
}) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle
          className={
            tone === "positive"
              ? "text-2xl tabular-nums text-emerald-600 dark:text-emerald-400"
              : tone === "negative"
                ? "text-2xl tabular-nums text-destructive"
                : tone === "warning"
                  ? "text-2xl tabular-nums text-amber-600 dark:text-amber-400"
                  : "text-2xl tabular-nums"
          }
        >
          {value}
        </CardTitle>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </CardHeader>
    </Card>
  )
}

function PnlRows({
  summary,
  money,
}: {
  summary: FinanceSummary
  money: (value: string | number) => string
}) {
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <tbody>
          <PnlRow label="Ventas netas" value={money(summary.sales.net)} />
          <PnlRow label="Otros ingresos" value={money(summary.otherIncome)} />
          <PnlRow
            label="Costo de venta teórico"
            value={`- ${money(summary.cogs.total)}`}
            negative
          />
          <PnlRow
            label="Gastos operativos"
            value={`- ${money(summary.opex)}`}
            negative
          />
          <PnlRow label="Nómina" value={`- ${money(summary.payroll)}`} negative />
          <PnlRow label="Impuestos" value={`- ${money(summary.taxes)}`} negative />
          <tr className="border-t-2 bg-muted/30 font-semibold">
            <td className="px-4 py-3">Utilidad operativa</td>
            <td
              className={
                summary.utility >= 0
                  ? "px-4 py-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400"
                  : "px-4 py-3 text-right tabular-nums text-destructive"
              }
            >
              {money(summary.utility)}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

function PnlRow({
  label,
  value,
  negative,
}: {
  label: string
  value: string
  negative?: boolean
}) {
  return (
    <tr className="border-t first:border-t-0">
      <td className="px-4 py-2 text-muted-foreground">{label}</td>
      <td
        className={
          negative
            ? "px-4 py-2 text-right tabular-nums text-destructive/80"
            : "px-4 py-2 text-right tabular-nums"
        }
      >
        {value}
      </td>
    </tr>
  )
}

function EntriesTable({
  entries,
  money,
  canApprove,
  canEdit,
  onVoid,
  onEdit,
}: {
  entries: FinanceEntry[]
  money: (value: string | number) => string
  canApprove: boolean
  canEdit: boolean
  onVoid: (entry: FinanceEntry) => void
  onEdit: (entry: FinanceEntry) => void
}) {
  if (entries.length === 0) {
    return (
      <div className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
        No hay movimientos en este periodo.
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-4 py-2 font-medium">Fecha</th>
            <th className="px-4 py-2 font-medium">Descripción</th>
            <th className="px-4 py-2 font-medium">Categoría</th>
            <th className="px-4 py-2 font-medium">Cuenta</th>
            <th className="px-4 py-2 font-medium">Estado</th>
            <th className="px-4 py-2 text-right font-medium">Total</th>
            {canApprove || canEdit ? <th className="px-4 py-2" /> : null}
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id} className="border-t">
              <td className="px-4 py-2 whitespace-nowrap tabular-nums">
                {formatDate(entry.issueDate)}
              </td>
              <td className="px-4 py-2">
                <span className="font-medium">{entry.description}</span>
                <span className="block text-xs text-muted-foreground">
                  {entry.kind === "EXPENSE" ? "Gasto" : "Ingreso"}
                  {entry.supplier ? ` · ${entry.supplier.name}` : ""}
                </span>
                {Number(entry.tax) > 0 || Number(entry.ieps) > 0 ? (
                  <span className="block text-[11px] text-muted-foreground">
                    IVA {money(entry.tax)}
                    {Number(entry.ieps) > 0
                      ? ` · IEPS ${money(entry.ieps)}`
                      : ""}
                  </span>
                ) : null}
              </td>
              <td className="px-4 py-2 text-muted-foreground">
                {entry.category?.name ?? "Sin categoría"}
              </td>
              <td className="px-4 py-2 text-muted-foreground">
                {entry.account?.name ?? "Sin cuenta"}
              </td>
              <td className="px-4 py-2">
                <Badge variant={financeStatusVariant(entry.status)} size="sm">
                  {FINANCE_STATUS_LABELS[entry.status]}
                </Badge>
              </td>
              <td
                className={
                  entry.kind === "EXPENSE"
                    ? "px-4 py-2 text-right tabular-nums text-destructive"
                    : "px-4 py-2 text-right tabular-nums text-emerald-600 dark:text-emerald-400"
                }
              >
                {entry.kind === "EXPENSE" ? "- " : "+ "}
                {money(entry.total)}
              </td>
              {canApprove || canEdit ? (
                <td className="px-4 py-2 text-right">
                  <div className="flex justify-end gap-1">
                    {canEdit && entry.status !== "VOID" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => onEdit(entry)}
                      >
                        Editar
                      </Button>
                    ) : null}
                    {canApprove && entry.status !== "VOID" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        onClick={() => onVoid(entry)}
                      >
                        Anular
                      </Button>
                    ) : null}
                  </div>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function FinanceView({
  summary,
  entries,
  accounts,
  categories,
  receipts,
  suppliers,
  purchases,
  purchaseIngredients,
  rangeLabel,
  from,
  to,
  initialTab,
  canManage,
  canApprove,
  canViewReports,
  canEditCatalog,
  canManagePurchases,
  initialPurchaseId,
}: {
  summary: FinanceSummary
  entries: FinanceEntry[]
  accounts: FinanceAccount[]
  categories: FinanceCategory[]
  receipts: FinanceReceipt[]
  suppliers: Supplier[]
  purchases: PurchaseListItem[]
  purchaseIngredients: PurchaseIngredient[]
  rangeLabel: string
  from: string
  to: string
  initialTab?: string
  canManage: boolean
  canApprove: boolean
  canViewReports: boolean
  canEditCatalog: boolean
  canManagePurchases: boolean
  initialPurchaseId?: string
}) {
  const money = useMoney()
  const router = useRouter()
  const visibleTabs = React.useMemo<readonly FinanceTab[]>(
    () =>
      canViewReports
        ? TABS
        : TABS.filter((item) => item !== "resumen" && item !== "reportes"),
    [canViewReports]
  )
  const defaultTab: FinanceTab = visibleTabs.includes(initialTab as FinanceTab)
    ? (initialTab as FinanceTab)
    : visibleTabs[0]
  const [tab, setTab] = usePersistentTab("finance-tab", visibleTabs, defaultTab)
  const [entryKind, setEntryKind] = React.useState<"EXPENSE" | "OTHER_INCOME" | null>(null)
  const [transferOpen, setTransferOpen] = React.useState(false)
  const [receiptOpen, setReceiptOpen] = React.useState(false)
  const [purchaseOpen, setPurchaseOpen] = React.useState(false)
  const [purchaseReviewId, setPurchaseReviewId] = React.useState<string | null>(
    initialPurchaseId ?? null
  )
  const [purchaseReviewOpen, setPurchaseReviewOpen] = React.useState(
    Boolean(initialPurchaseId)
  )
  const [purchaseReviewDirty, setPurchaseReviewDirty] = React.useState(false)
  const [pendingPurchaseReviewId, setPendingPurchaseReviewId] =
    React.useState<string | null>(null)
  const [accountOpen, setAccountOpen] = React.useState(false)
  const [categoryOpen, setCategoryOpen] = React.useState(false)
  const [voidTarget, setVoidTarget] = React.useState<FinanceEntry | null>(null)
  const [editTarget, setEditTarget] = React.useState<FinanceEntry | null>(null)
  const [expenseSource, setExpenseSource] = React.useState<ExpenseSource>("ALL")
  const [voidPending, startVoid] = React.useTransition()
  const purchasesEnabled = useFeature("purchases")
  const showPurchases = purchasesEnabled && canManagePurchases
  const visiblePurchases = showPurchases ? purchases : []
  const pendingPurchases = visiblePurchases.filter(
    (purchase) =>
      purchase.status !== "APPROVED" && purchase.status !== "REJECTED"
  )
  const hasProcessingPurchases = visiblePurchases.some(
    (purchase) => purchase.status === "PROCESSING"
  )

  React.useEffect(() => {
    if (!hasProcessingPurchases) return

    const timer = window.setInterval(() => {
      router.refresh()
    }, 2500)

    return () => window.clearInterval(timer)
  }, [hasProcessingPurchases, router])

  const expenses = entries.filter((entry) => entry.kind === "EXPENSE")
  const incomes = entries.filter((entry) => entry.kind === "OTHER_INCOME")
  const pendingReceipts = receipts.filter(
    (receipt) => receipt.status === "EXTRACTED" || receipt.status === "FAILED"
  )

  const rangeValue = React.useMemo<DateRange | undefined>(() => {
    const fromDate = toLocalDate(from)
    const toDate = toLocalDate(to)
    return fromDate && toDate ? { from: fromDate, to: toDate } : undefined
  }, [from, to])

  const periodPresets: DateRangePreset[] = [
    {
      label: "Mes actual",
      range: () => ({ from: startOfMonth(new Date()), to: todayStart() }),
    },
    {
      label: "Mes anterior",
      range: () => {
        const previous = new Date(
          new Date().getFullYear(),
          new Date().getMonth() - 1,
          1
        )
        return { from: previous, to: endOfMonth(previous) }
      },
    },
    { label: "7 días", range: () => ({ from: daysAgo(7), to: todayStart() }) },
    { label: "30 días", range: () => ({ from: daysAgo(30), to: todayStart() }) },
    { label: "90 días", range: () => ({ from: daysAgo(90), to: todayStart() }) },
  ]

  function changeRange(next: DateRange | undefined) {
    if (!next?.from || !next.to) {
      if (!next) {
        const params = new URLSearchParams({ tab })
        router.push(`/finance?${params.toString()}`)
      }
      return
    }

    const params = new URLSearchParams({
      from: toISODate(next.from),
      to: toISODate(next.to),
      tab,
    })
    router.push(`/finance?${params.toString()}`)
  }

  const cashFlowRows = [
    { label: "Ventas en efectivo", value: summary.cash.sales.cash },
    { label: "Ventas con terminal", value: summary.cash.sales.terminal },
    { label: "Transferencias", value: summary.cash.sales.transfer },
    { label: "Mercado Pago (links)", value: summary.cash.sales.mercadoPagoLink },
    { label: "Otros ingresos", value: summary.cash.otherIncome },
    { label: "Gastos pagados", value: -summary.cash.expenses },
    { label: "Compras de inventario", value: -summary.cash.purchases },
  ].filter((row) => row.value !== 0)

  const cashFlowCards = [
    { label: "Ventas en efectivo", value: summary.cash.sales.cash },
    { label: "Ventas con terminal", value: summary.cash.sales.terminal },
    { label: "Transferencias", value: summary.cash.sales.transfer },
    { label: "Mercado Pago (links)", value: summary.cash.sales.mercadoPagoLink },
  ].filter((row) => row.value !== 0)

  function openPurchaseReview(id: string) {
    if (purchaseReviewId && purchaseReviewId !== id && purchaseReviewDirty) {
      setPendingPurchaseReviewId(id)
      return
    }

    if (purchaseReviewId !== id) {
      setPurchaseReviewDirty(false)
    }

    setPurchaseReviewId(id)
    setPurchaseReviewOpen(true)
    router.refresh()
  }

  function discardPurchaseDraft() {
    if (!pendingPurchaseReviewId) return

    setPurchaseReviewDirty(false)
    setPurchaseReviewId(pendingPurchaseReviewId)
    setPurchaseReviewOpen(true)
    setPendingPurchaseReviewId(null)
  }

  function closePurchaseReview() {
    setPurchaseReviewOpen(false)
    clearPurchaseQueryParam()
  }

  function finishPurchaseReview() {
    setPurchaseReviewOpen(false)
    setPurchaseReviewId(null)
    setPurchaseReviewDirty(false)
    setPendingPurchaseReviewId(null)
    clearPurchaseQueryParam()
  }

  function clearPurchaseQueryParam() {
    if (typeof window === "undefined") return

    const params = new URLSearchParams(window.location.search)
    if (!params.has("purchase")) return

    params.delete("purchase")
    const query = params.toString()
    window.history.replaceState(
      window.history.state,
      "",
      `/finance${query ? `?${query}` : ""}`
    )
  }

  function handlePurchaseCaptured(id: string) {
    router.refresh()

    const toastId = toast.loading("Leyendo el ticket con IA…")

    waitForPurchaseReady(id)
      .then(() => {
        router.refresh()
        toast.success("Ticket listo para revisar", {
          id: toastId,
          action: {
            label: "Revisar",
            onClick: () => openPurchaseReview(id),
          },
        })
      })
      .catch((error) => {
        router.refresh()
        toast.error(
          error instanceof Error
            ? error.message
            : "No se pudo leer el ticket",
          { id: toastId }
        )
      })
  }

  function handleManualPurchaseCreated() {
    router.refresh()
  }

  function confirmVoid() {
    if (!voidTarget) return
    const id = voidTarget.id

    startVoid(async () => {
      const result = await voidFinanceEntry(id)

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo anular el movimiento")
        return
      }

      toast.success("Movimiento anulado")
      setVoidTarget(null)
      router.refresh()
    })
  }

  function exportCsv() {
    const rows = entryKind
      ? entries.filter((entry) => entry.kind === entryKind)
      : entries
    const header = [
      "Fecha",
      "Tipo",
      "Descripción",
      "Categoría",
      "Cuenta",
      "Estado",
      "Subtotal",
      "IVA",
      "IEPS",
      "Total",
      "Referencia",
    ]
    const escape = (value: string | number | null) =>
      `"${String(value ?? "").replaceAll('"', '""')}"`
    const body = rows.map((entry) =>
      [
        formatDate(entry.issueDate),
        entry.kind === "EXPENSE" ? "Gasto" : "Ingreso",
        entry.description,
        entry.category?.name ?? "",
        entry.account?.name ?? "",
        FINANCE_STATUS_LABELS[entry.status],
        entry.subtotal,
        entry.tax,
        entry.ieps,
        entry.total,
        entry.reference ?? "",
      ]
        .map(escape)
        .join(",")
    )
    const blob = new Blob([[header.join(","), ...body].join("\n")], {
      type: "text/csv;charset=utf-8",
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `finanzas-${todayISO()}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="@container/main flex flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">Finanzas</h1>
          <p className="text-sm text-muted-foreground">
            Utilidad, gastos, caja y tickets del negocio. Periodo: {rangeLabel}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DateRangePicker
            id="finance-period"
            value={rangeValue}
            onChange={changeRange}
            presets={periodPresets}
            ariaLabel="Periodo de finanzas"
            className="w-full sm:w-auto"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <MetricCard
          label="Utilidad del periodo"
          value={money(summary.utility)}
          hint={`Margen ${percent(summary.margin)}`}
          tone={summary.utility >= 0 ? "positive" : "negative"}
        />
        <MetricCard
          label="Ventas netas"
          value={money(summary.sales.net)}
          hint={`${summary.sales.orders} cuentas · propinas ${money(summary.sales.tips)}`}
        />
        <MetricCard
          label="Gastos"
          value={money(summary.expenses.total)}
          hint={`Compras ${money(summary.purchases.total)}`}
          tone="negative"
        />
        <MetricCard
          label="Flujo de caja"
          value={money(summary.cash.net)}
          hint={`Entradas ${money(summary.cash.in)} · salidas ${money(summary.cash.out)}`}
          tone={summary.cash.net >= 0 ? "positive" : "negative"}
        />
      </div>

      {summary.cogs.incompleteLines > 0 ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <div className="flex min-w-0 flex-col gap-2">
            <p>
              Hay {summary.cogs.incompleteLines} artículo(s) vendidos sin receta
              o sin costo completo. La utilidad puede estar inflada.
            </p>
            {summary.cogs.gaps.length ? (
              <details className="text-xs">
                <summary className="cursor-pointer font-medium">
                  Ver artículos
                </summary>
                <ul className="mt-2 max-h-40 space-y-2 overflow-y-auto pr-2">
                  {summary.cogs.gaps.map((gap) => (
                    <li
                      key={`${gap.itemId}-${gap.variantId ?? "base"}`}
                      className="text-muted-foreground"
                    >
                      {canEditCatalog ? (
                        <Link
                          href={`/catalog?edit=${encodeURIComponent(gap.itemId)}`}
                          className="font-medium text-foreground underline underline-offset-2"
                        >
                          {gap.itemName}
                        </Link>
                      ) : (
                        <span className="font-medium text-foreground">
                          {gap.itemName}
                        </span>
                      )}
                      {gap.variantName ? ` · ${gap.variantName}` : ""} ×{" "}
                      {gap.quantity} — {gap.reason}
                      {gap.missing?.length ? (
                        <ul className="mt-1 ml-4 space-y-1">
                          {gap.missing.map((part) => (
                            <li
                              key={`${part.itemId}-${part.variantId ?? "base"}`}
                            >
                              {canEditCatalog ? (
                                <Link
                                  href={`/catalog?edit=${encodeURIComponent(part.itemId)}`}
                                  className="font-medium text-foreground underline underline-offset-2"
                                >
                                  {part.itemName}
                                </Link>
                              ) : (
                                <span className="font-medium text-foreground">
                                  {part.itemName}
                                </span>
                              )}
                              {part.variantName ? ` · ${part.variantName}` : ""}{" "}
                              × {part.quantity} — {part.reason}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {!canEditCatalog ? (
                  <p className="mt-2">
                    Solo administración o inventario puede corregir la receta o
                    el costo.
                  </p>
                ) : null}
              </details>
            ) : null}
          </div>
        </div>
      ) : null}

      <Tabs value={tab} onValueChange={(value) => setTab(value as FinanceTab)}>
        <TabsList className="justify-start">
          {canViewReports ? (
            <TabsTrigger value="resumen">Resumen</TabsTrigger>
          ) : null}
          <TabsTrigger value="movimientos">Movimientos</TabsTrigger>
          <TabsTrigger value="gastos">
            {purchasesEnabled ? "Gastos y compras" : "Gastos"}
          </TabsTrigger>
          <TabsTrigger value="ingresos">Ingresos</TabsTrigger>
          <TabsTrigger value="caja">Caja</TabsTrigger>
          {canViewReports ? (
            <TabsTrigger value="reportes">Reportes</TabsTrigger>
          ) : null}
          <TabsTrigger value="configuracion">Configuración</TabsTrigger>
        </TabsList>

        <TabsContent value="resumen" className="flex flex-col gap-4">
          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <Card>
              <CardHeader>
                <CardTitle>Estado de resultados</CardTitle>
                <CardDescription>
                  Utilidad con costo teórico de recetas. Las compras van al flujo
                  de caja, no al P&amp;L.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <PnlRows summary={summary} money={money} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Flujo de caja</CardTitle>
                <CardDescription>
                  Efectivo que entró y salió en el periodo.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 text-sm">
                {cashFlowRows.length ? (
                  cashFlowRows.map((row) => (
                    <div key={row.label} className="flex justify-between gap-3">
                      <span className="text-muted-foreground">{row.label}</span>
                      <span
                        className={
                          row.value < 0
                            ? "tabular-nums text-destructive"
                            : "tabular-nums"
                        }
                      >
                        {money(row.value)}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-muted-foreground">
                    Sin movimientos de caja en el periodo.
                  </p>
                )}
                <div className="flex justify-between border-t pt-3 font-semibold">
                  <span>Neto</span>
                  <span
                    className={
                      summary.cash.net >= 0
                        ? "tabular-nums text-emerald-600 dark:text-emerald-400"
                        : "tabular-nums text-destructive"
                    }
                  >
                    {money(summary.cash.net)}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Gastos por categoría</CardTitle>
                <CardDescription>Top del periodo</CardDescription>
              </CardHeader>
              <CardContent>
                {summary.expenses.byCategory.length ? (
                  <div className="flex flex-col gap-2">
                    {summary.expenses.byCategory.slice(0, 8).map((row) => (
                      <div key={row.id} className="flex items-center justify-between gap-3 text-sm">
                        <span className="truncate text-muted-foreground">{row.name}</span>
                        <span className="shrink-0 tabular-nums">{money(row.total)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Aún no hay gastos en el periodo.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Proveedores</CardTitle>
                <CardDescription>Compras y gastos del periodo</CardDescription>
              </CardHeader>
              <CardContent>
                {summary.topSuppliers.length ? (
                  <div className="flex flex-col gap-2">
                    {summary.topSuppliers.slice(0, 8).map((supplier) => (
                      <div key={supplier.id} className="flex items-center justify-between gap-3 text-sm">
                        <span className="truncate text-muted-foreground">{supplier.name}</span>
                        <span className="shrink-0 tabular-nums">{money(supplier.total)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Aún no hay compras o gastos con proveedor.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="movimientos" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1">
              {[
                { value: "ALL", label: "Todos" },
                { value: "EXPENSE", label: "Gastos" },
                { value: "OTHER_INCOME", label: "Ingresos" },
              ].map((filter) => (
                <Button
                  key={filter.value}
                  size="sm"
                  variant={entryKind === filter.value || (filter.value === "ALL" && entryKind === null) ? "secondary" : "ghost"}
                  onClick={() =>
                    setEntryKind(
                      filter.value === "ALL"
                        ? null
                        : (filter.value as "EXPENSE" | "OTHER_INCOME")
                    )
                  }
                >
                  {filter.label}
                </Button>
              ))}
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={exportCsv}>
                <DownloadIcon data-icon="inline-start" />
                Exportar CSV
              </Button>
              <Button size="sm" variant="outline" onClick={() => window.print()}>
                <PrinterIcon data-icon="inline-start" />
                Imprimir / PDF
              </Button>
              {canManage ? (
                <Button size="sm" variant="outline" onClick={() => setReceiptOpen(true)}>
                  <CameraIcon data-icon="inline-start" />
                  Capturar ticket
                </Button>
              ) : null}
            </div>
          </div>
          <EntriesTable
            entries={
              entryKind
                ? entries.filter((entry) => entry.kind === entryKind)
                : entries
            }
            money={money}
            canApprove={canApprove}
            canEdit={canManage}
            onVoid={setVoidTarget}
            onEdit={setEditTarget}
          />
        </TabsContent>

        <TabsContent value="gastos" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">Gastos y compras</h2>
              <p className="text-sm text-muted-foreground">
                {pendingReceipts.length > 0
                  ? `${pendingReceipts.length} ticket(s) leídos esperan revisión.`
                  : "Gastos operativos y compras de inventario del periodo."}
                {pendingPurchases.length > 0
                  ? ` ${pendingPurchases.length} compra(s) por revisar.`
                  : ""}
                {" Incluye tickets por revisar y compras aprobadas en el periodo, aunque la fecha impresa sea anterior."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {canManage ? (
                <Button size="sm" variant="outline" onClick={() => setReceiptOpen(true)}>
                  <CameraIcon data-icon="inline-start" />
                  Capturar ticket
                </Button>
              ) : null}
              {canManage || showPurchases ? (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button size="sm" />
                    }
                  >
                    <PlusIcon data-icon="inline-start" />
                    Nuevo
                    <ChevronDownIcon data-icon="inline-end" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {canManage ? (
                      <DropdownMenuItem
                        onClick={() => setEntryKind("EXPENSE")}
                      >
                        <ReceiptTextIcon />
                        Gasto
                      </DropdownMenuItem>
                    ) : null}
                    {showPurchases ? (
                      <DropdownMenuItem onClick={() => setPurchaseOpen(true)}>
                        <ShoppingBasketIcon />
                        Compra de inventario
                      </DropdownMenuItem>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </div>
          </div>

          {showPurchases && !canManage ? (
            <details className="rounded-xl border bg-muted/10">
              <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
                Capturar compra de inventario
              </summary>
              <div className="border-t p-4">
                <TicketCapture onCreated={handlePurchaseCaptured} />
              </div>
            </details>
          ) : null}

          <div className="flex flex-wrap gap-1">
            {[
              { value: "ALL", label: "Todos" },
              { value: "EXPENSE", label: "Gastos" },
              ...(showPurchases
                ? [
                    { value: "PURCHASE", label: "Compras" },
                    { value: "PENDING", label: "Por revisar" },
                  ]
                : []),
            ].map((option) => (
              <Button
                key={option.value}
                size="sm"
                variant={
                  expenseSource === option.value ? "secondary" : "ghost"
                }
                onClick={() =>
                  setExpenseSource(option.value as ExpenseSource)
                }
              >
                {option.label}
              </Button>
            ))}
          </div>

          <FinanceExpensesTable
            entries={expenses}
            purchases={visiblePurchases}
            source={expenseSource}
            money={money}
            canApprove={canApprove}
            canEdit={canManage}
            onVoid={setVoidTarget}
            onEdit={setEditTarget}
            onReviewPurchase={openPurchaseReview}
          />
        </TabsContent>

        <TabsContent value="ingresos" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">Ingresos</h2>
              <p className="text-sm text-muted-foreground">
                Las ventas del POS se leen de sus pagos; aquí van los ingresos
                distintos a ventas.
              </p>
            </div>
            {canManage ? (
              <Button size="sm" onClick={() => setEntryKind("OTHER_INCOME")}>
                <PlusIcon data-icon="inline-start" />
                Nuevo ingreso
              </Button>
            ) : null}
          </div>
          <EntriesTable
            entries={incomes}
            money={money}
            canApprove={canApprove}
            canEdit={canManage}
            onVoid={setVoidTarget}
            onEdit={setEditTarget}
          />
        </TabsContent>

        <TabsContent value="caja" className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {cashFlowCards.map((row) => (
              <MetricCard key={row.label} label={row.label} value={money(row.value)} />
            ))}
            {summary.cash.out !== 0 ? (
              <MetricCard
                label="Salidas"
                value={money(summary.cash.out)}
                tone="negative"
              />
            ) : null}
            <MetricCard
              label="Neto del periodo"
              value={money(summary.cash.net)}
              tone={summary.cash.net >= 0 ? "positive" : "negative"}
            />
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Cuentas</CardTitle>
                <CardDescription>
                  Saldos iniciales y cuentas disponibles para gastos y
                  transferencias.
                </CardDescription>
              </div>
              {canManage ? (
                <Button size="sm" variant="outline" onClick={() => setTransferOpen(true)}>
                  <ArrowRightLeftIcon data-icon="inline-start" />
                  Transferir
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 font-medium">Cuenta</th>
                      <th className="px-4 py-2 font-medium">Tipo</th>
                      <th className="px-4 py-2 text-right font-medium">Saldo inicial</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((account) => (
                      <tr key={account.id} className="border-t">
                        <td className="px-4 py-2 font-medium">{account.name}</td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {FINANCE_ACCOUNT_LABELS[account.type]}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">
                          {money(account.openingBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                La caja operativa del POS se abre, cierra y corta desde Punto de
                venta. Finanzas enlaza esos gastos con el turno.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reportes" className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Estado de resultados</CardTitle>
              <CardDescription>{rangeLabel}</CardDescription>
            </CardHeader>
            <CardContent>
              <PnlRows summary={summary} money={money} />
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>IVA estimado</CardTitle>
                <CardDescription>
                  Informativo. No sustituye la declaración.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">IVA trasladado</span>
                  <span className="tabular-nums">{money(summary.iva.transferred)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">IVA acreditable</span>
                  <span className="tabular-nums">{money(summary.iva.creditable)}</span>
                </div>
                <div className="flex justify-between border-t pt-2 font-semibold">
                  <span>Estimado a pagar</span>
                  <span className="tabular-nums">{money(summary.iva.payable)}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  El IVA acreditable requiere CFDI válidos y revisión del
                  contador.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Compras y costo</CardTitle>
                <CardDescription>Memo del periodo</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Compras aprobadas</span>
                  <span className="tabular-nums">{money(summary.purchases.total)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Costo teórico de venta</span>
                  <span className="tabular-nums">{money(summary.cogs.total)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Gastos operativos</span>
                  <span className="tabular-nums">{money(summary.opex)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Nómina manual</span>
                  <span className="tabular-nums">{money(summary.payroll)}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="configuracion" className="flex flex-col gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Cuentas</CardTitle>
                <CardDescription>Caja, banco, tarjeta o monedero.</CardDescription>
              </div>
              {canManage ? (
                <Button size="sm" variant="outline" onClick={() => setAccountOpen(true)}>
                  <PlusIcon data-icon="inline-start" />
                  Nueva cuenta
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 font-medium">Nombre</th>
                      <th className="px-4 py-2 font-medium">Tipo</th>
                      <th className="px-4 py-2 font-medium">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((account) => (
                      <tr key={account.id} className="border-t">
                        <td className="px-4 py-2 font-medium">{account.name}</td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {FINANCE_ACCOUNT_LABELS[account.type]}
                        </td>
                        <td className="px-4 py-2">
                          <Badge variant={account.isActive ? "success" : "secondary"} size="sm">
                            {account.isActive ? "Activa" : "Inactiva"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div>
                <CardTitle>Categorías</CardTitle>
                <CardDescription>
                  Definen el P&amp;L, el IVA y los reportes.
                </CardDescription>
              </div>
              {canManage ? (
                <Button size="sm" variant="outline" onClick={() => setCategoryOpen(true)}>
                  <PlusIcon data-icon="inline-start" />
                  Nueva categoría
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 font-medium">Nombre</th>
                      <th className="px-4 py-2 font-medium">Grupo</th>
                      <th className="px-4 py-2 font-medium">Uso</th>
                      <th className="px-4 py-2 font-medium">Comportamiento</th>
                      <th className="px-4 py-2 font-medium">IVA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((category) => (
                      <tr key={category.id} className="border-t">
                        <td className="px-4 py-2 font-medium">{category.name}</td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {FINANCE_GROUP_LABELS[category.group]}
                        </td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {category.group === "REVENUE" ? "Ingreso" : "Gasto"}
                        </td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {category.costBehavior === "FIXED"
                            ? "Fijo"
                            : category.costBehavior === "VARIABLE"
                              ? "Variable"
                              : "Mixto"}
                        </td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {category.isDeductible ? "Deducible" : "No deducible"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {canManage ? (
        <>
          <FinanceEntryDialog
            open={entryKind !== null && entryKind !== "OTHER_INCOME"}
            onOpenChange={(open) => {
              if (!open) setEntryKind(null)
            }}
            kind="EXPENSE"
            categories={categories}
            accounts={accounts}
          />
          <FinanceEntryDialog
            open={entryKind === "OTHER_INCOME"}
            onOpenChange={(open) => {
              if (!open) setEntryKind(null)
            }}
            kind="OTHER_INCOME"
            categories={categories}
            accounts={accounts}
          />
          <FinanceEntryDialog
            key={editTarget?.id ?? "edit"}
            open={Boolean(editTarget)}
            onOpenChange={(open) => {
              if (!open) setEditTarget(null)
            }}
            kind={editTarget?.kind ?? "EXPENSE"}
            entry={editTarget}
            categories={categories}
            accounts={accounts}
          />
          <FinanceReceiptDialog
            open={receiptOpen}
            onOpenChange={setReceiptOpen}
            categories={categories}
            accounts={accounts}
            suppliers={suppliers}
            canManagePurchases={canManagePurchases}
            onPurchaseCreated={handlePurchaseCaptured}
          />
          <FinanceTransferDialog
            open={transferOpen}
            onOpenChange={setTransferOpen}
            accounts={accounts}
          />
          <FinanceAccountDialog open={accountOpen} onOpenChange={setAccountOpen} />
          <FinanceCategoryDialog open={categoryOpen} onOpenChange={setCategoryOpen} />
        </>
      ) : null}

      {showPurchases && purchaseOpen ? (
        <PurchaseDialog
          open
          onOpenChange={setPurchaseOpen}
          suppliers={suppliers.filter((supplier) => supplier.isActive)}
          ingredients={purchaseIngredients}
          onCreated={handleManualPurchaseCreated}
        />
      ) : null}

      {purchaseReviewId ? (
        <PurchaseReviewDialog
          key={purchaseReviewId}
          open={purchaseReviewOpen}
          purchaseId={purchaseReviewId}
          canManage={canManagePurchases}
          onOpenChange={(open) => {
            if (open) setPurchaseReviewOpen(true)
            else closePurchaseReview()
          }}
          onFinished={finishPurchaseReview}
          onDirtyChange={setPurchaseReviewDirty}
        />
      ) : null}

      <AlertDialog
        open={Boolean(pendingPurchaseReviewId)}
        onOpenChange={(open) => {
          if (!open) setPendingPurchaseReviewId(null)
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-amber-500/10 text-amber-600 dark:bg-amber-400/20 dark:text-amber-400">
              <TriangleAlertIcon />
            </AlertDialogMedia>
            <AlertDialogTitle>Cambios sin aprobar</AlertDialogTitle>
            <AlertDialogDescription>
              Tienes cambios sin aprobar en otra compra. Si abres esta, se
              descartarán.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={discardPurchaseDraft}>
              Descartar y abrir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(voidTarget)}
        onOpenChange={(open) => {
          if (!open) setVoidTarget(null)
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive">
              <Trash2Icon />
            </AlertDialogMedia>
            <AlertDialogTitle>Anular movimiento</AlertDialogTitle>
            <AlertDialogDescription>
              {voidTarget
                ? `“${voidTarget.description}” dejará de contar en la utilidad y el flujo de caja.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={voidPending}
              onClick={confirmVoid}
            >
              Anular
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
