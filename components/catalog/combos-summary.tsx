"use client"

import * as React from "react"
import {
  CircleDollarSignIcon,
  GroupIcon,
  PercentIcon,
  TicketPercentIcon,
} from "lucide-react"

import {
  formatMarginPercent,
  type ArticleListItem,
  type Recipe,
} from "@/lib/catalog"
import { useMoney } from "@/lib/currency"

import { KpiCard } from "@/components/kpi-card"

import { comboCost, comboPricing } from "./combo-metrics"

export function CombosSummary({
  combos,
  recipes,
}: {
  combos: ArticleListItem[]
  recipes: Recipe[]
}) {
  const money = useMoney()
  const metrics = React.useMemo(() => {
    const active = combos.filter((combo) => combo.isActive)
    const withPromotion = combos.filter(
      (combo) => combo.promotions?.[0]?.isActive
    )

    const averagePrice =
      combos.length > 0
        ? combos.reduce((total, combo) => total + Number(combo.price), 0) /
          combos.length
        : null

    let totalMargin = 0
    let totalEffective = 0
    let marginCount = 0

    for (const combo of combos) {
      const cost = comboCost(combo, recipes)
      const { effective } = comboPricing(combo)
      if (cost === null || effective <= 0) continue

      totalMargin += effective - cost
      totalEffective += effective
      marginCount += 1
    }

    return {
      active: active.length,
      withPromotion: withPromotion.length,
      withoutPromotion: combos.length - withPromotion.length,
      averagePrice,
      averageMargin: marginCount > 0 ? totalMargin / marginCount : null,
      averageMarginPercent:
        totalEffective > 0 ? totalMargin / totalEffective : null,
    }
  }, [combos, recipes])

  return (
    <div className="grid auto-rows-fr grid-cols-2 gap-4 sm:grid-cols-4">
      <KpiCard
        icon={GroupIcon}
        value={metrics.active}
        title="Combos activos"
        hint={`${combos.length} en total.`}
      />
      <KpiCard
        icon={TicketPercentIcon}
        value={metrics.withPromotion}
        title="Con promoción"
        hint={`${metrics.withoutPromotion} sin promoción activa.`}
      />
      <KpiCard
        icon={CircleDollarSignIcon}
        value={
          metrics.averagePrice === null ? "—" : money(metrics.averagePrice)
        }
        title="Precio promedio"
        hint="Precio normal de los combos."
      />
      <KpiCard
        icon={PercentIcon}
        value={
          metrics.averageMargin === null
            ? "—"
            : formatMarginPercent(metrics.averageMarginPercent)
        }
        title="Margen promedio"
        hint={
          metrics.averageMargin === null
            ? "Sin costos completos."
            : `${money(metrics.averageMargin)} por combo, sobre el precio efectivo.`
        }
      />
    </div>
  )
}
