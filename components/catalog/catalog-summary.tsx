"use client"

import * as React from "react"
import {
  BlenderIcon,
  CircleDollarSignIcon,
  PackageIcon,
  PercentIcon,
  SoupIcon,
  UtensilsCrossedIcon,
} from "lucide-react"

import {
  formatMarginPercent,
  priceWithoutTax,
  suggestedPriceFromCost,
  type ArticleListItem,
  type Recipe,
} from "@/lib/catalog"
import { useMoney } from "@/lib/currency"

import { KpiCard } from "@/components/kpi-card"

export function CatalogSummary({
  mode,
  recipes,
  articles,
  taxRate,
  pricesIncludeTax,
}: {
  mode: "recipes" | "articles"
  recipes: Recipe[]
  articles: ArticleListItem[]
  /** Tasa de IVA por defecto de la organización (fracción). */
  taxRate: string
  /** `true`: los precios del catálogo incluyen impuesto. */
  pricesIncludeTax: boolean
}) {
  const money = useMoney()
  const metrics = React.useMemo(() => {
    const activeRecipes = recipes.filter((recipe) => recipe.isActive)
    const published = recipes.filter((recipe) => recipe.itemId)
    const produces = recipes.filter((recipe) => recipe.producesIngredient)
    const withCost = recipes.filter(
      (recipe) => recipe.estimatedCost !== null && recipe.estimatedCost !== undefined
    )
    const averageCost =
      withCost.length > 0
        ? withCost.reduce(
            (total, recipe) => total + Number(recipe.estimatedCost),
            0
          ) / withCost.length
        : null

    const articleById = new Map(
      articles.map((article) => [article.id, article])
    )
    const articleByCatalogEntry = new Map(
      articles
        .filter((article) => article.catalogEntryId)
        .map((article) => [article.catalogEntryId as string, article])
    )

    let totalCost = 0
    let totalCostNetPrice = 0

    for (const recipe of withCost) {
      const cost = Number(recipe.estimatedCost)
      const article = recipe.itemId
        ? (articleById.get(recipe.itemId) ?? null)
        : recipe.catalogEntryId
          ? (articleByCatalogEntry.get(recipe.catalogEntryId) ?? null)
          : null
      const rate = article?.taxRate ?? taxRate
      const actualPrice = article ? Number(article.price) : null
      const finalPrice =
        actualPrice !== null && actualPrice > 0
          ? actualPrice
          : suggestedPriceFromCost(cost, rate, pricesIncludeTax)
      const netPrice = priceWithoutTax(
        finalPrice,
        rate,
        pricesIncludeTax
      )

      if (netPrice === null || netPrice <= 0) continue

      totalCost += cost
      totalCostNetPrice += netPrice
    }

    const averageCostPercent =
      totalCostNetPrice > 0 ? totalCost / totalCostNetPrice : null

    const activeArticles = articles.filter((article) => article.isActive)
    const withRecipe = articles.filter(
      (article) => (article.recipes?.length ?? article._count.recipes) > 0
    )
    const withoutRecipe = articles.length - withRecipe.length

    const costByProduct = new Map(
      recipes
        .filter(
          (recipe) =>
            recipe.isActive &&
            recipe.itemId &&
            recipe.variantId === null
        )
        .map((recipe) => [recipe.itemId as string, recipe])
    )

    const margins = articles
      .filter((article) => article.isActive)
      .flatMap((article) => {
        const recipe = costByProduct.get(article.id)
        const manualCost =
          article.manualCost === null ? null : Number(article.manualCost)
        const usableManualCost =
          manualCost !== null && Number.isFinite(manualCost) && manualCost > 0
            ? manualCost
            : null

        if (!recipe) {
          const articleTaxRate = article.taxRate ?? taxRate
          const variants = article.variants.filter(
            (variant) => variant.isActive
          )

          if (variants.length === 0) {
            if (usableManualCost === null) return []

            const netPrice = priceWithoutTax(
              Number(article.price),
              articleTaxRate,
              pricesIncludeTax
            )
            if (netPrice === null || netPrice <= 0) return []
            return [{ price: netPrice, amount: netPrice - usableManualCost }]
          }

          return variants.flatMap((variant) => {
            const manual =
              variant.manualCost === null
                ? usableManualCost
                : Number(variant.manualCost)
            if (manual === null || !Number.isFinite(manual) || manual <= 0) {
              return []
            }

            const netPrice = priceWithoutTax(
              Number(article.price) + Number(variant.priceAdjust),
              articleTaxRate,
              pricesIncludeTax
            )
            if (netPrice === null || netPrice <= 0) return []
            return [{ price: netPrice, amount: netPrice - manual }]
          })
        }

        const articleTaxRate = article.taxRate ?? taxRate
        const variants = article.variants.filter((variant) => variant.isActive)
        const costByVariant = new Map(
          (recipe.variantCosts ?? []).map((cost) => [
            cost.variantId,
            cost.estimatedCost,
          ])
        )

        if (variants.length === 0) {
          if (recipe.estimatedCost === null) return []
          const netPrice = priceWithoutTax(
            Number(article.price),
            articleTaxRate,
            pricesIncludeTax
          )
          if (netPrice === null || netPrice <= 0) return []
          return [
            {
              price: netPrice,
              amount: netPrice - Number(recipe.estimatedCost),
            },
          ]
        }

        return variants.flatMap((variant) => {
          const cost =
            costByVariant.get(variant.id) ?? recipe.estimatedCost
          if (cost === null || cost === undefined) return []
          const netPrice = priceWithoutTax(
            Number(article.price) + Number(variant.priceAdjust),
            articleTaxRate,
            pricesIncludeTax
          )
          if (netPrice === null || netPrice <= 0) return []
          return [{ price: netPrice, amount: netPrice - Number(cost) }]
        })
      })

    const averageMargin =
      margins.length > 0
        ? margins.reduce((total, margin) => total + margin.amount, 0) /
          margins.length
        : null
    const totalMargin = margins.reduce(
      (total, margin) => total + margin.amount,
      0
    )
    const totalPrice = margins.reduce(
      (total, margin) => total + margin.price,
      0
    )
    const averageMarginPercent =
      margins.length > 0 && totalPrice > 0 ? totalMargin / totalPrice : null

    return {
      activeRecipes: activeRecipes.length,
      inactiveRecipes: recipes.length - activeRecipes.length,
      published: published.length,
      standalone: recipes.length - published.length,
      produces: produces.length,
      averageCost,
      averageCostPercent,
      activeArticles: activeArticles.length,
      inactiveArticles: articles.length - activeArticles.length,
      withRecipe: withRecipe.length,
      withoutRecipe,
      averageMargin,
      averageMarginPercent,
    }
  }, [recipes, articles, taxRate, pricesIncludeTax])

  if (mode === "recipes") {
    return (
      <div className="grid auto-rows-fr grid-cols-2 gap-4 sm:grid-cols-4">
        <KpiCard
          icon={BlenderIcon}
          value={metrics.activeRecipes}
          title="Recetas activas"
          hint={`${recipes.length} en total, ${metrics.inactiveRecipes} ${
            metrics.inactiveRecipes === 1 ? "inactiva" : "inactivas"
          }.`}
        />
        <KpiCard
          icon={SoupIcon}
          value={metrics.published}
          title="Publicadas como artículo"
          hint={`${metrics.standalone} solo existen como receta.`}
        />
        <KpiCard
          icon={PackageIcon}
          value={metrics.produces}
          title="Producen insumo"
          hint="Pueden producirse por lote y usarse en otras recetas."
        />
        <KpiCard
          icon={CircleDollarSignIcon}
          value={
            metrics.averageCost === null
              ? "—"
              : money(metrics.averageCost)
          }
          valueNote={
            metrics.averageCostPercent === null
              ? "—"
              : formatMarginPercent(metrics.averageCostPercent)
          }
          title="Costo promedio"
          hint={
            pricesIncludeTax
              ? "Insumos default con costo registrado y porcentaje sobre el precio sin IVA."
              : "Insumos default con costo registrado y porcentaje sobre el precio neto."
          }
        />
      </div>
    )
  }

  return (
    <div className="grid auto-rows-fr grid-cols-2 gap-4 sm:grid-cols-4">
      <KpiCard
        icon={SoupIcon}
        value={metrics.activeArticles}
        title="Artículos activos"
        hint={`${articles.length} en total, ${metrics.inactiveArticles} ${
          metrics.inactiveArticles === 1 ? "inactivo" : "inactivos"
        }.`}
      />
      <KpiCard
        icon={BlenderIcon}
        value={metrics.withRecipe}
        title="Con receta"
        hint="Descuentan inventario al venderse."
      />
      <KpiCard
        icon={UtensilsCrossedIcon}
        value={metrics.withoutRecipe}
        title="Sin receta"
        hint="No modifican el inventario."
      />
      <KpiCard
        icon={PercentIcon}
        value={
          metrics.averageMargin === null ? "—" : money(metrics.averageMargin)
        }
        valueNote={
          metrics.averageMarginPercent === null
            ? "—"
            : formatMarginPercent(metrics.averageMarginPercent)
        }
        title="Margen promedio"
        hint={
          pricesIncludeTax
            ? "Precio sin IVA menos costo de cada presentación, promedio ponderado."
            : "Precio neto menos costo de cada presentación, promedio ponderado."
        }
      />
    </div>
  )
}
