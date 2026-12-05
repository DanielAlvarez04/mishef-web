import { redirect } from "next/navigation"

import { ReportsView } from "@/components/reports/reports-view"
import { apiFetch } from "@/lib/api"
import { getActiveBranch } from "@/lib/branch-server"
import type { CashSessionList, ChargesReport } from "@/lib/cash"
import type {
  InventoryReport,
  KitchenReport,
  PaymentAnalyticsReport,
  PosOperationsReport,
  SalesReport,
} from "@/lib/dashboard"
import type { FoodCostReport } from "@/lib/food-cost"
import type { LeakageReport } from "@/lib/leakage"
import { canReadMoney, canWorkKitchen } from "@/lib/orders"
import { requireUser } from "@/lib/session"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

const OPERATIONS_ROLES = ["ADMIN", "WAITER", "KITCHEN", "INVENTORY_MANAGER"]
const FOOD_COST_ROLES = ["ADMIN", "INVENTORY_MANAGER", "CASHIER"]

/** Periodos ofrecidos por el selector de reportes. */
const PERIODS = [7, 30, 90] as const

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const user = await requireUser()
  const params = await searchParams
  const rawDays = Array.isArray(params.days) ? params.days[0] : params.days
  const parsed = Number(rawDays)
  const days = PERIODS.find((value) => value === parsed) ?? 7

  const money = canReadMoney(user.roles)
  const operations =
    user.roles.some((role) => OPERATIONS_ROLES.includes(role)) ||
    canWorkKitchen(user.roles)
  const foodCostAllowed = user.roles.some((role) =>
    FOOD_COST_ROLES.includes(role)
  )

  if (!money && !operations && !foodCostAllowed) {
    redirect("/dashboard")
  }

  const { from, to } = range(days)

  const [
    salesResponse,
    inventoryResponse,
    kitchenResponse,
    operationsResponse,
    paymentsResponse,
    sessionsResponse,
    chargesResponse,
    foodCostResponse,
    leakageResponse,
    branch,
  ] = await Promise.all([
    money
      ? apiFetch(`/reports/sales?from=${from}&to=${to}`)
      : Promise.resolve(null),
    operations
      ? apiFetch(`/reports/inventory?from=${from}&to=${to}`)
      : Promise.resolve(null),
    operations
      ? apiFetch(`/reports/kitchen?from=${from}&to=${to}`)
      : Promise.resolve(null),
    money
      ? apiFetch(`/analytics/pos-operations?from=${from}&to=${to}`)
      : Promise.resolve(null),
    money
      ? apiFetch(`/analytics/payments?from=${from}&to=${to}`)
      : Promise.resolve(null),
    money
      ? apiFetch(`/cash/sessions?from=${from}&to=${to}&limit=50`)
      : Promise.resolve(null),
    money
      ? apiFetch(`/cash/reports/charges?from=${from}&to=${to}`)
      : Promise.resolve(null),
    foodCostAllowed
      ? apiFetch("/catalog/items/food-cost")
      : Promise.resolve(null),
    money
      ? apiFetch(`/reports/leakage?days=${days}`)
      : Promise.resolve(null),
    getActiveBranch(),
  ])

  const sales =
    salesResponse && salesResponse.ok
      ? ((await salesResponse.json()) as SalesReport)
      : null
  const inventory =
    inventoryResponse && inventoryResponse.ok
      ? ((await inventoryResponse.json()) as InventoryReport)
      : null
  const kitchen =
    kitchenResponse && kitchenResponse.ok
      ? ((await kitchenResponse.json()) as KitchenReport)
      : null
  const operationsReport =
    operationsResponse && operationsResponse.ok
      ? ((await operationsResponse.json()) as PosOperationsReport)
      : null
  const payments =
    paymentsResponse && paymentsResponse.ok
      ? ((await paymentsResponse.json()) as PaymentAnalyticsReport)
      : null
  const sessions =
    sessionsResponse && sessionsResponse.ok
      ? ((await sessionsResponse.json()) as CashSessionList)
      : null
  const charges =
    chargesResponse && chargesResponse.ok
      ? ((await chargesResponse.json()) as ChargesReport)
      : null
  const foodCost =
    foodCostResponse && foodCostResponse.ok
      ? ((await foodCostResponse.json()) as FoodCostReport)
      : null
  const leakage =
    leakageResponse && leakageResponse.ok
      ? ((await leakageResponse.json()) as LeakageReport)
      : null
  const initialTab =
    typeof params.tab === "string" ? params.tab : undefined

  return (
    <ReportsView
      days={days}
      sales={sales}
      inventory={inventory}
      kitchen={kitchen}
      operations={operationsReport}
      payments={payments}
      sessions={sessions}
      charges={charges}
      foodCost={foodCost}
      leakage={leakage}
      branch={branch}
      initialTab={initialTab}
      showBenchmark={money}
      pricesIncludeTax={user.organizationPricesIncludeTax}
    />
  )
}

/** Periodo en fechas `YYYY-MM-DD` (hora local del servidor). */
function range(days: number): { from: string; to: string } {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  start.setDate(start.getDate() - (days - 1))

  const format = (date: Date) => {
    const month = `${date.getMonth() + 1}`.padStart(2, "0")
    const day = `${date.getDate()}`.padStart(2, "0")
    return `${date.getFullYear()}-${month}-${day}`
  }

  return { from: format(start), to: format(now) }
}
