"use client"

import {
  CheckCircle2Icon,
  ClockIcon,
  Loader2Icon,
  TriangleAlertIcon,
  XCircleIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { FinanceEntry } from "@/lib/finance"
import { FINANCE_STATUS_LABELS, financeStatusVariant } from "@/lib/finance"
import {
  purchaseStatusLabel,
  purchaseStatusVariant,
  type PurchaseListItem,
} from "@/lib/purchases"

export type ExpenseSource = "ALL" | "EXPENSE" | "PURCHASE" | "PENDING"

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

function PurchaseStatusIcon({ status }: { status: PurchaseListItem["status"] }) {
  if (status === "PROCESSING") {
    return <Loader2Icon className="size-3.5 animate-spin" />
  }
  if (status === "APPROVED") {
    return <CheckCircle2Icon className="size-3.5" />
  }
  if (status === "FAILED") {
    return <TriangleAlertIcon className="size-3.5" />
  }
  if (status === "REJECTED") {
    return <XCircleIcon className="size-3.5" />
  }
  return <ClockIcon className="size-3.5" />
}

type Row =
  | { key: string; kind: "entry"; date: string; entry: FinanceEntry }
  | { key: string; kind: "purchase"; date: string; purchase: PurchaseListItem }

export function FinanceExpensesTable({
  entries,
  purchases,
  source,
  money,
  canApprove,
  canEdit,
  onVoid,
  onEdit,
  onReviewPurchase,
}: {
  entries: FinanceEntry[]
  purchases: PurchaseListItem[]
  source: ExpenseSource
  money: (value: string | number) => string
  canApprove: boolean
  canEdit: boolean
  onVoid: (entry: FinanceEntry) => void
  onEdit: (entry: FinanceEntry) => void
  onReviewPurchase: (purchaseId: string) => void
}) {
  const rows: Row[] = []

  if (source !== "PURCHASE" && source !== "PENDING") {
    for (const entry of entries) {
      rows.push({
        key: `entry-${entry.id}`,
        kind: "entry",
        date: entry.issueDate,
        entry,
      })
    }
  }

  if (source !== "EXPENSE") {
    for (const purchase of purchases) {
      if (source === "PENDING") {
        if (
          purchase.status === "APPROVED" ||
          purchase.status === "REJECTED"
        ) {
          continue
        }
      }

      if (source === "ALL" && purchase.status === "REJECTED") continue

      rows.push({
        key: `purchase-${purchase.id}`,
        kind: "purchase",
        date: purchase.purchasedAt,
        purchase,
      })
    }
  }

  rows.sort(
    (left, right) => new Date(right.date).getTime() - new Date(left.date).getTime()
  )

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
        {source === "PURCHASE"
          ? "No hay compras en este periodo."
          : source === "PENDING"
            ? "No hay compras por revisar."
            : source === "EXPENSE"
              ? "No hay gastos en este periodo."
              : "No hay gastos ni compras en este periodo."}
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-4 py-2 font-medium">Fecha</th>
            <th className="px-4 py-2 font-medium">Origen</th>
            <th className="px-4 py-2 font-medium">Descripción</th>
            <th className="px-4 py-2 font-medium">Categoría</th>
            <th className="px-4 py-2 font-medium">Cuenta</th>
            <th className="px-4 py-2 font-medium">Estado</th>
            <th className="px-4 py-2 text-right font-medium">Total</th>
            <th className="px-4 py-2" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            if (row.kind === "entry") {
              const entry = row.entry

              return (
                <tr key={row.key} className="border-t">
                  <td className="px-4 py-2 whitespace-nowrap tabular-nums">
                    {formatDate(entry.issueDate)}
                  </td>
                  <td className="px-4 py-2">
                    <Badge variant="outline" size="sm">
                      Gasto
                    </Badge>
                  </td>
                  <td className="px-4 py-2">
                    <span className="font-medium">{entry.description}</span>
                    {entry.supplier ? (
                      <span className="block text-xs text-muted-foreground">
                        {entry.supplier.name}
                      </span>
                    ) : null}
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
                  <td className="px-4 py-2 text-right tabular-nums text-destructive">
                    - {money(entry.total)}
                  </td>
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
                </tr>
              )
            }

            const purchase = row.purchase
            const pending = purchase.status !== "APPROVED"

            return (
              <tr key={row.key} className="border-t">
                <td className="px-4 py-2 whitespace-nowrap tabular-nums">
                  {formatDate(purchase.purchasedAt)}
                </td>
                <td className="px-4 py-2">
                  <Badge variant="secondary" size="sm">
                    Compra
                  </Badge>
                </td>
                <td className="px-4 py-2">
                  <button
                    type="button"
                    onClick={() => onReviewPurchase(purchase.id)}
                    className="text-left font-medium hover:underline"
                  >
                    {purchase.supplier?.name ??
                      (purchase.status === "PROCESSING"
                        ? "Ticket en proceso"
                        : "Compra de inventario")}
                  </button>
                  <span className="block text-xs text-muted-foreground">
                    {purchase.folio ? `Folio ${purchase.folio} · ` : ""}
                    {purchase._count?.items ?? 0} línea(s)
                  </span>
                </td>
                <td className="px-4 py-2 text-muted-foreground">Inventario</td>
                <td className="px-4 py-2 text-muted-foreground">—</td>
                <td className="px-4 py-2">
                  <Badge
                    variant={purchaseStatusVariant(purchase.status)}
                    size="sm"
                  >
                    <span className="flex items-center gap-1">
                      <PurchaseStatusIcon status={purchase.status} />
                      {purchaseStatusLabel(purchase.status)}
                    </span>
                  </Badge>
                </td>
                <td className="px-4 py-2 text-right tabular-nums text-destructive">
                  - {money(purchase.total)}
                </td>
                <td className="px-4 py-2 text-right">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onReviewPurchase(purchase.id)}
                  >
                    {pending ? "Revisar" : "Ver"}
                  </Button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
