import { TriangleAlertIcon } from "lucide-react"

import { CatalogClient } from "@/components/catalog/catalog-client"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { apiFetch } from "@/lib/api"
import { getActiveBranch } from "@/lib/branch-server"
import {
  canManageCatalog,
  type ArticleListItem,
  type Category,
  type Ingredient,
  type IngredientCategory,
  type OptionGroup,
  type OptionGroupPreset,
  type Recipe,
} from "@/lib/catalog"
import { CurrencyProvider } from "@/lib/currency"
import { isFeatureEnabled } from "@/lib/features"
import { getEffectiveFeatures } from "@/lib/features-server"
import type { CatalogProposal } from "@/lib/forecast"
import { requireAnyRole } from "@/lib/session"

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const user = await requireAnyRole(["ADMIN", "INVENTORY_MANAGER"])
  const params = await searchParams
  const initialEditId =
    typeof params.edit === "string" ? params.edit : undefined
  const initialTab =
    typeof params.tab === "string" ? params.tab : undefined
  const features = await getEffectiveFeatures()
  const catalogAiEnabled = isFeatureEnabled(features, "catalog.ai")

  const [
    recipesResponse,
    productsResponse,
    articleCategoriesResponse,
    recipeCategoriesResponse,
    ingredientCategoriesResponse,
    ingredientsResponse,
    optionGroupsResponse,
    optionPresetsResponse,
    branch,
    kitchenSettingsResponse,
    proposalsResponse,
  ] = await Promise.all([
    apiFetch("/catalog/recipes?includeInactive=true"),
    // `includeArchived` trae los borradores de artículo de las recetas.
    apiFetch("/catalog/items?includeInactive=true&includeArchived=true"),
    apiFetch("/catalog/categories?kind=article"),
    apiFetch("/catalog/categories?kind=recipe"),
    apiFetch("/inventory/ingredient-categories"),
    apiFetch("/inventory/ingredients?includeInactive=true"),
    apiFetch("/catalog/option-groups"),
    apiFetch("/catalog/option-groups/presets"),
    getActiveBranch(),
    apiFetch("/kitchen/settings"),
    catalogAiEnabled
      ? apiFetch("/intel/catalog/proposals")
      : Promise.resolve(null),
  ])

  if (
    !recipesResponse.ok ||
    !productsResponse.ok ||
    !articleCategoriesResponse.ok ||
    !recipeCategoriesResponse.ok ||
    !ingredientCategoriesResponse.ok ||
    !ingredientsResponse.ok ||
    !optionGroupsResponse.ok ||
    !optionPresetsResponse.ok
  ) {
    return (
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <Card className="max-w-md text-center">
          <CardHeader className="items-center">
            <TriangleAlertIcon className="size-6 text-destructive" />
            <CardTitle>No se pudo cargar el catálogo</CardTitle>
            <CardDescription>
              La API no respondió correctamente. Comprueba que está en marcha e
              inténtalo de nuevo.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  const [
    recipes,
    articles,
    articleCategories,
    recipeCategories,
    ingredientCategories,
    ingredients,
    optionGroups,
    optionPresets,
  ] = await Promise.all([
    recipesResponse.json() as Promise<Recipe[]>,
    productsResponse.json() as Promise<ArticleListItem[]>,
    articleCategoriesResponse.json() as Promise<Category[]>,
    recipeCategoriesResponse.json() as Promise<Category[]>,
    ingredientCategoriesResponse.json() as Promise<IngredientCategory[]>,
    ingredientsResponse.json() as Promise<Ingredient[]>,
    optionGroupsResponse.json() as Promise<OptionGroup[]>,
    optionPresetsResponse.json() as Promise<OptionGroupPreset[]>,
  ])

  const kitchenSettings = kitchenSettingsResponse.ok
    ? ((await kitchenSettingsResponse.json()) as { prepMinutes?: number })
    : null
  const businessPrepMinutes = kitchenSettings?.prepMinutes ?? 15
  const initialProposals =
    proposalsResponse?.ok
      ? ((await proposalsResponse.json()) as CatalogProposal[])
      : []

  return (
    <CurrencyProvider currency={user.organizationCurrency} symbolOnly>
      <CatalogClient
        recipes={recipes}
        articles={articles}
        articleCategories={articleCategories}
        recipeCategories={recipeCategories}
        ingredientCategories={ingredientCategories}
        ingredients={ingredients}
        optionGroups={optionGroups}
        optionPresets={
          user.organizationUseCoreOptionGroups ? optionPresets : []
        }
        canManage={canManageCatalog(user.roles)}
        branch={branch}
        taxRate={user.organizationTaxRate}
        pricesIncludeTax={user.organizationPricesIncludeTax}
        businessPrepMinutes={businessPrepMinutes}
        initialEditId={initialEditId}
        initialTab={initialTab}
        initialProposals={initialProposals}
      />
    </CurrencyProvider>
  )
}


