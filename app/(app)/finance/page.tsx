import { TriangleAlertIcon } from "lucide-react"

import { FinanceView } from "@/components/finance/finance-view"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { apiFetch } from "@/lib/api"
import {
  financeRange,
  type FinanceAccount,
  type FinanceAiConfig,
  type FinanceCategory,
  type FinanceEntry,
  type FinanceReceipt,
  type FinanceSummary,
  canApproveFinance,
  canManageFinance,
  canViewFinanceReports,
} from "@/lib/finance"
import { requireAnyRole } from "@/lib/session"
import type { Supplier } from "@/lib/purchases"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function param(
  params: Record<string, string | string[] | undefined>,
  name: string
): string | undefined {
  const value = params[name]
  return Array.isArray(value) ? value[0] : value
}

/**
 * Lee JSON sin romper la página cuando la API responde 204 o 200 con body
 * vacío (por ejemplo, `GET /finance/ai-config` cuando no hay configuración).
 */
async function readJson<T>(response: Response, fallback: T): Promise<T> {
  if (!response.ok) return fallback

  const text = await response.text()
  if (!text) return fallback

  try {
    return JSON.parse(text) as T
  } catch {
    return fallback
  }
}

export default async function FinancePage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const user = await requireAnyRole([
    "ADMIN",
    "SUPERVISOR",
    "CASHIER",
    "INVENTORY_MANAGER",
  ])
  const params = await searchParams
  const range = financeRange({
    days: param(params, "days"),
    month: param(params, "month"),
  })
  const tab = param(params, "tab") ?? "resumen"

  const [summaryResponse, entriesResponse, accountsResponse, categoriesResponse, receiptsResponse, aiConfigResponse, suppliersResponse] =
    await Promise.all([
      apiFetch(`/finance/summary?from=${range.from}&to=${range.to}`),
      apiFetch(`/finance/entries?from=${range.from}&to=${range.to}&limit=200`),
      apiFetch("/finance/accounts"),
      apiFetch("/finance/categories"),
      apiFetch("/finance/receipts"),
      apiFetch("/finance/ai-config"),
      apiFetch("/suppliers"),
    ])

  const summary = await readJson<FinanceSummary | null>(summaryResponse, null)

  if (!summaryResponse.ok || !summary) {
    return (
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <Card className="max-w-md text-center">
          <CardHeader className="items-center">
            <TriangleAlertIcon className="size-6 text-destructive" />
            <CardTitle>No se pudieron cargar las finanzas</CardTitle>
            <CardDescription>
              La API no respondió correctamente. Comprueba que esté en marcha e
              inténtalo de nuevo.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  const entries = await readJson<FinanceEntry[]>(entriesResponse, [])
  const accounts = await readJson<FinanceAccount[]>(accountsResponse, [])
  const categories = await readJson<FinanceCategory[]>(categoriesResponse, [])
  const receipts = await readJson<FinanceReceipt[]>(receiptsResponse, [])
  const aiConfig = await readJson<FinanceAiConfig | null>(aiConfigResponse, null)
  const suppliers = await readJson<Supplier[]>(suppliersResponse, [])

  return (
    <FinanceView
      summary={summary}
      entries={entries}
      accounts={accounts}
      categories={categories}
      receipts={receipts}
      suppliers={suppliers}
      aiConfig={aiConfig}
      rangeLabel={range.label}
      days={param(params, "days")}
      initialTab={tab}
      canManage={canManageFinance(user.roles)}
      canApprove={canApproveFinance(user.roles)}
      canViewReports={canViewFinanceReports(user.roles)}
      canConfig={user.roles.includes("ADMIN")}
    />
  )
}
