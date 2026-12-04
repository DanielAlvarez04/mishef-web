"use client"

import * as React from "react"
import {
  CircleDollarSignIcon,
  ClockIcon,
  PackageIcon,
  TrendingDownIcon,
} from "lucide-react"

import { KpiCard } from "@/components/kpi-card"
import type { Branch } from "@/lib/branches"
import {
  formatQuantity,
  unitLabel,
  type Ingredient,
  type UnitCode,
} from "@/lib/catalog"
import { useMoney } from "@/lib/currency"
import type { InventoryReport } from "@/lib/dashboard"

const CONSUMPTION_DAYS = 30
const CRITICAL_DAYS = 7

interface ConsumptionRow {
  name: string
  quantity: number
  unit: UnitCode
  days: number | null
}

/**
 * Tarjetas de resumen de la tab Inventario.
 *
 * Todo se calcula con los insumos ya cargados; el reporte de inventario solo
 * se usa para el consumo del periodo (y para estimar la cobertura).
 */
export function InventorySummary({
  ingredients,
  report,
  branch,
  branches,
}: {
  ingredients: Ingredient[]
  report: InventoryReport | null
  branch: Branch | null
  /** Sucursales activas; en Modo Global se evalúa cada una. */
  branches: Branch[]
}) {
  const money = useMoney()
  const isGlobal = branch === null

  const metrics = React.useMemo(() => {
    const active = ingredients.filter((ingredient) => ingredient.isActive)
    const activeBranches = branches.filter((item) => item.isActive)

    // Modo Global: el total consolidado puede estar sobre el mínimo mientras
    // una sucursal se queda sin stock. Se evalúa cada sucursal (una fila
    // ausente de BranchStock cuenta como 0).
    const lowInAnyBranch = (ingredient: Ingredient) =>
      activeBranches.some((item) => {
        const row = ingredient.branchStocks?.find(
          (stock) => stock.branchId === item.id
        )
        const quantity = row ? Number(row.quantity) : 0
        return quantity <= Number(ingredient.minStock)
      })

    const outInAnyBranch = (ingredient: Ingredient) =>
      activeBranches.some((item) => {
        const row = ingredient.branchStocks?.find(
          (stock) => stock.branchId === item.id
        )
        const quantity = row ? Number(row.quantity) : 0
        return quantity <= 0
      })

    const lowStock = isGlobal
      ? active.filter(lowInAnyBranch)
      : active.filter((ingredient) => ingredient.isLowStock)
    const outOfStock = isGlobal
      ? active.filter(outInAnyBranch)
      : active.filter((ingredient) => Number(ingredient.currentStock) <= 0)
    const inactive = ingredients.length - active.length

    const withCost = active.filter((ingredient) => ingredient.unitCost !== null)
    const value = withCost.reduce(
      (total, ingredient) =>
        total + Number(ingredient.currentStock) * Number(ingredient.unitCost),
      0
    )

    const byName = new Map(active.map((ingredient) => [ingredient.name, ingredient]))

    const consumption: ConsumptionRow[] = (report?.consumption ?? []).map(
      (row) => {
        const ingredient = byName.get(row.name)
        const daily = row.quantity / CONSUMPTION_DAYS
        const days =
          ingredient && daily > 0
            ? Number(ingredient.currentStock) / daily
            : null

        return {
          name: row.name,
          quantity: row.quantity,
          unit:
            ingredient?.displayUnit ?? (row.displayUnit as UnitCode) ?? "UNIT",
          days,
        }
      }
    )

    const coverage = consumption
      .filter((row): row is ConsumptionRow & { days: number } => row.days !== null)
      .sort((a, b) => a.days - b.days)
    const critical = coverage.filter((row) => row.days < CRITICAL_DAYS)

    return {
      active: active.length,
      lowStock: lowStock.length,
      outOfStock: outOfStock.length,
      inactive,
      branchCount: activeBranches.length,
      value,
      withoutCost: active.length - withCost.length,
      consumedCount: consumption.length,
      consumption: consumption.slice(0, 4),
      criticalCount: critical.length,
      critical: critical.slice(0, 3),
    }
  }, [ingredients, report, branches, isGlobal])

  const statusHint = [
    `Bajo mínimo: ${metrics.lowStock}`,
    `Agotados: ${metrics.outOfStock}`,
    `Inactivos: ${metrics.inactive}`,
    isGlobal
      ? `Evaluado en ${metrics.branchCount} ${
          metrics.branchCount === 1 ? "sucursal" : "sucursales"
        }`
      : null,
  ]
    .filter(Boolean)
    .join(" · ")

  const valueHint = `${
    metrics.withoutCost > 0
      ? `${metrics.withoutCost} ${
          metrics.withoutCost === 1 ? "insumo" : "insumos"
        } sin costo registrado`
      : "Todos los insumos tienen costo registrado"
  }. ${branch ? branch.name : "Toda la organización"}.`

  const consumptionHint =
    report === null
      ? "Reporte no disponible."
      : metrics.consumption.length === 0
        ? "Sin consumo registrado."
        : `Mayor consumo: ${metrics.consumption
            .map(
              (row) =>
                `${row.name} (${formatQuantity(row.quantity)} ${unitLabel(row.unit)})`
            )
            .join(" · ")}.`

  const coverageHint =
    metrics.critical.length === 0
      ? `Ningún insumo de alto consumo se agota en menos de ${CRITICAL_DAYS} días.`
      : `Se agotan en menos de ${CRITICAL_DAYS} días: ${metrics.critical
          .map((row) => {
            const days = row.days < 1 ? "<1" : Math.floor(row.days)
            return `${row.name} (${days} ${days === 1 ? "día" : "días"})`
          })
          .join(" · ")}.`

  return (
    <div className="grid auto-rows-fr grid-cols-2 gap-4 sm:grid-cols-4">
      <KpiCard
        icon={PackageIcon}
        value={metrics.active}
        title="Insumos activos"
        hint={`${statusHint}.`}
      />
      <KpiCard
        icon={CircleDollarSignIcon}
        value={money(metrics.value)}
        title="Valor del inventario"
        hint={valueHint}
      />
      <KpiCard
        icon={TrendingDownIcon}
        value={report === null ? "—" : metrics.consumedCount}
        title={`Consumo · ${CONSUMPTION_DAYS} días`}
        hint={consumptionHint}
      />
      <KpiCard
        icon={ClockIcon}
        value={metrics.criticalCount}
        title="Insumos en riesgo"
        hint={coverageHint}
      />
    </div>
  )
}
