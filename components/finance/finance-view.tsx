"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowRightLeftIcon,
  CameraIcon,
  DownloadIcon,
  PlusIcon,
  PrinterIcon,
  Trash2Icon,
  TriangleAlertIcon,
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
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import { usePersistentTab } from "@/hooks/use-persistent-tab"
import { useMoney } from "@/lib/currency"
import {
  FINANCE_ACCOUNT_LABELS,
  FINANCE_GROUP_LABELS,
  FINANCE_STATUS_LABELS,
  financeStatusVariant,
  type FinanceAccount,
  type FinanceAiConfig,
  type FinanceCategory,
  type FinanceEntry,
  type FinanceReceipt,
  type FinanceSummary,
} from "@/lib/finance"
import type { Supplier } from "@/lib/purchases"

import { saveFinanceAiConfig, voidFinanceEntry } from "@/app/(app)/finance/actions"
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
  timeZone: "America/Mexico_City",
})

function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date)
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`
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
  aiConfig,
  rangeLabel,
  days,
  initialTab,
  canManage,
  canApprove,
  canViewReports,
  canConfig,
}: {
  summary: FinanceSummary
  entries: FinanceEntry[]
  accounts: FinanceAccount[]
  categories: FinanceCategory[]
  receipts: FinanceReceipt[]
  suppliers: Supplier[]
  aiConfig: FinanceAiConfig | null
  rangeLabel: string
  days?: string
  initialTab?: string
  canManage: boolean
  canApprove: boolean
  canViewReports: boolean
  canConfig: boolean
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
  const [accountOpen, setAccountOpen] = React.useState(false)
  const [categoryOpen, setCategoryOpen] = React.useState(false)
  const [voidTarget, setVoidTarget] = React.useState<FinanceEntry | null>(null)
  const [editTarget, setEditTarget] = React.useState<FinanceEntry | null>(null)
  const [voidPending, startVoid] = React.useTransition()
  const [aiPending, startAi] = React.useTransition()

  const expenses = entries.filter((entry) => entry.kind === "EXPENSE")
  const incomes = entries.filter((entry) => entry.kind === "OTHER_INCOME")
  const pendingReceipts = receipts.filter(
    (receipt) => receipt.status === "EXTRACTED" || receipt.status === "FAILED"
  )

  const periodLinks = [
    { label: "Mes actual", href: `/finance?month=1&tab=${tab}` },
    { label: "7 días", href: `/finance?days=7&tab=${tab}` },
    { label: "30 días", href: `/finance?days=30&tab=${tab}` },
    { label: "90 días", href: `/finance?days=90&tab=${tab}` },
  ]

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
    link.download = `finanzas-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  function saveAi(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)

    startAi(async () => {
      const result = await saveFinanceAiConfig(form)

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo guardar la configuración")
        return
      }

      toast.success("Configuración de IA guardada")
      router.refresh()
    })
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
        <div className="flex flex-wrap gap-1">
          {periodLinks.map((period) => (
            <Button
              key={period.label}
              size="sm"
              nativeButton={false}
              variant={
                (period.label === "Mes actual" && !days) ||
                (days && period.label.startsWith(days))
                  ? "secondary"
                  : "ghost"
              }
              render={<Link href={period.href} />}
            >
              {period.label}
            </Button>
          ))}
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
          <p>
            Hay {summary.cogs.incompleteLines} artículo(s) vendidos sin receta o
            sin costo completo. La utilidad puede estar inflada.
          </p>
        </div>
      ) : null}

      <Tabs value={tab} onValueChange={(value) => setTab(value as FinanceTab)}>
        <TabsList className="w-full justify-start overflow-x-auto">
          {canViewReports ? (
            <TabsTrigger value="resumen">Resumen</TabsTrigger>
          ) : null}
          <TabsTrigger value="movimientos">Movimientos</TabsTrigger>
          <TabsTrigger value="gastos">Gastos</TabsTrigger>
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
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Ventas en efectivo</span>
                  <span className="tabular-nums">{money(summary.cash.cashSales)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Ventas en banco</span>
                  <span className="tabular-nums">{money(summary.cash.bankSales)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Gastos pagados</span>
                  <span className="tabular-nums text-destructive">
                    - {money(summary.cash.out)}
                  </span>
                </div>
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
                <p className="text-xs text-muted-foreground">
                  Incluye compras aprobadas sin gasto financiero vinculado
                  ({money(summary.cash.purchasesUnlinked)}).
                </p>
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
              <h2 className="text-lg font-semibold">Gastos</h2>
              <p className="text-sm text-muted-foreground">
                {pendingReceipts.length > 0
                  ? `${pendingReceipts.length} ticket(s) leídos esperan revisión.`
                  : "Captura manual o con foto/PDF del ticket."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {canManage ? (
                <>
                  <Button size="sm" variant="outline" onClick={() => setReceiptOpen(true)}>
                    <CameraIcon data-icon="inline-start" />
                    Capturar ticket
                  </Button>
                  <Button size="sm" onClick={() => setEntryKind("EXPENSE")}>
                    <PlusIcon data-icon="inline-start" />
                    Nuevo gasto
                  </Button>
                </>
              ) : null}
            </div>
          </div>
          <EntriesTable
            entries={expenses}
            money={money}
            canApprove={canApprove}
            canEdit={canManage}
            onVoid={setVoidTarget}
            onEdit={setEditTarget}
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
            <MetricCard label="Ventas en efectivo" value={money(summary.cash.cashSales)} />
            <MetricCard label="Ventas en banco" value={money(summary.cash.bankSales)} />
            <MetricCard label="Gastos pagados" value={money(summary.cash.out)} tone="negative" />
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

          {canConfig ? (
            <Card>
              <CardHeader>
                <CardTitle>IA de tickets</CardTitle>
                <CardDescription>
                  Configura el proveedor por organización. Si no hay clave
                  propia, se usa la de plataforma. La clave se guarda cifrada y
                  nunca se devuelve.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={saveAi} className="grid gap-4 lg:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="ai-provider">Proveedor</Label>
                    <Input
                      id="ai-provider"
                      name="provider"
                      defaultValue={aiConfig?.provider ?? "openai-compatible"}
                      placeholder="opencode-go"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="ai-base-url">URL base</Label>
                    <Input
                      id="ai-base-url"
                      name="baseUrl"
                      defaultValue={aiConfig?.baseUrl ?? ""}
                      placeholder="https://…/v1"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="ai-model">Modelo de texto</Label>
                    <Input
                      id="ai-model"
                      name="model"
                      defaultValue={aiConfig?.model ?? ""}
                      placeholder="deepseek-v4.1-flash"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="ai-vision">Modelo de imágenes</Label>
                    <Input
                      id="ai-vision"
                      name="visionModel"
                      defaultValue={aiConfig?.visionModel ?? ""}
                      placeholder="deepseek-v4.1-flash"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="ai-pdf">Modelo de PDF</Label>
                    <Input
                      id="ai-pdf"
                      name="pdfModel"
                      defaultValue={aiConfig?.pdfModel ?? ""}
                      placeholder="claude-haiku-5-5"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="ai-limit">Límite mensual de tokens</Label>
                    <Input
                      id="ai-limit"
                      name="monthlyTokenLimit"
                      type="number"
                      min="0"
                      defaultValue={aiConfig?.monthlyTokenLimit ?? ""}
                      placeholder="500000"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5 lg:col-span-2">
                    <Label htmlFor="ai-key">Clave API (BYOK)</Label>
                    <Input
                      id="ai-key"
                      name="apiKey"
                      type="password"
                      autoComplete="new-password"
                      placeholder={
                        aiConfig?.hasKey
                          ? "•••••••• (guardada; escribe otra para cambiarla)"
                          : "Opcional: usa la clave de plataforma"
                      }
                    />
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="isEnabled" defaultChecked={aiConfig?.isEnabled ?? true} />
                    IA activa para esta organización
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="clearApiKey" />
                    Borrar la clave guardada
                  </label>
                  <div className="flex items-center justify-between gap-2 lg:col-span-2">
                    <Badge variant={aiConfig?.hasKey ? "success" : "secondary"} size="sm">
                      {aiConfig?.hasKey ? "Clave propia configurada" : "Usando clave de plataforma"}
                    </Badge>
                    <Button type="submit" disabled={aiPending}>
                      {aiPending ? "Guardando…" : "Guardar IA"}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}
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
