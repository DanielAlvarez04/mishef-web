"use client"

import { useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  BlenderIcon,
  GroupIcon,
  SoupIcon,
  TagsIcon,
  Trash2Icon,
  UnlinkIcon,
  WandSparklesIcon,
} from "lucide-react"
import { toast } from "sonner"

import dynamic from "next/dynamic"

import {
  activateItem,
  deactivateItem,
  deleteItems,
  deleteRecipe,
  deleteRecipes,
  unpublishRecipe,
  updateRecipe,
} from "@/app/(app)/catalog/actions"
import { useFeature } from "@/components/features-provider"
import type { ProductSaveAs } from "@/components/catalog/product-dialog"
import { ArticlesTable } from "@/components/catalog/articles-table"
import { CategoriesTab } from "@/components/catalog/categories-tab"
import { CatalogSummary } from "@/components/catalog/catalog-summary"
import { CombosSummary } from "@/components/catalog/combos-summary"
import { CombosTable } from "@/components/catalog/combos-table"
import { ImportDialog } from "@/components/catalog/import-dialog"
import { ProduceDialog } from "@/components/catalog/produce-dialog"
import { RecipesTable } from "@/components/catalog/recipes-table"
import { usePersistentBoolean } from "@/hooks/use-persistent-boolean"
import { usePersistentTab } from "@/hooks/use-persistent-tab"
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
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useActionForm } from "@/hooks/use-action-form"
import type { Branch } from "@/lib/branches"
import type {
  ArticleListItem,
  Category,
  Ingredient,
  IngredientCategory,
  OptionGroup,
  OptionGroupPreset,
  Recipe,
} from "@/lib/catalog"
import type { CatalogProposal } from "@/lib/forecast"

const CATALOG_TABS = [
  "articulos",
  "recetas",
  "combos",
  "categorias",
  "ia",
] as const

/**
 * El diálogo de artículo es el componente más pesado del panel (~99 KB) y solo
 * se necesita al abrirlo: cargarlo aparte deja la tabla y los filtros listos
 * antes. Se usa `ssr: false` porque es un modal que nunca se pinta en el HTML
 * inicial.
 */
const ProductDialog = dynamic(
  () =>
    import("@/components/catalog/product-dialog").then(
      (mod) => mod.ProductDialog
    ),
  { ssr: false }
)

/** El panel de IA solo se descarga cuando se abre su tab. */
const CatalogAiClient = dynamic(
  () =>
    import("@/components/catalog/catalog-ai-client").then(
      (mod) => mod.CatalogAiClient
    ),
  { ssr: false }
)

export function CatalogClient({
  recipes,
  articles,
  articleCategories,
  recipeCategories,
  ingredientCategories,
  ingredients,
  optionGroups,
  optionPresets,
  canManage,
  branch,
  taxRate,
  pricesIncludeTax,
  businessPrepMinutes,
  initialEditId,
  initialTab,
  initialProposals,
}: {
  recipes: Recipe[]
  articles: ArticleListItem[]
  articleCategories: Category[]
  recipeCategories: Category[]
  ingredientCategories: IngredientCategory[]
  ingredients: Ingredient[]
  optionGroups: OptionGroup[]
  optionPresets: OptionGroupPreset[]
  canManage: boolean
  branch: Branch | null
  /** Tasa de IVA por defecto de la organización (fracción). */
  taxRate: string
  /** `true`: los precios del catálogo incluyen impuesto. */
  pricesIncludeTax: boolean
  /** Tiempo de preparación del negocio, usado como placeholder. */
  businessPrepMinutes: number
  /** Artículo a abrir en el diálogo (enlaces desde Finanzas u otros). */
  initialEditId?: string
  /** Pestaña solicitada desde una ruta antigua (`/catalog/ai`). */
  initialTab?: string
  /** Propuestas de Catálogo IA ya cargadas por el servidor. */
  initialProposals: CatalogProposal[]
}) {
  const router = useRouter()
  const rowForm = useActionForm(() => router.refresh())
  // Los artículos archivados no se listan, pero el diálogo los necesita para
  // conservar presentaciones, opciones y precio al cambiar de chip.
  const visibleArticles = articles.filter((article) => !article.isArchived)
  const regularArticles = visibleArticles.filter((article) => !article.isCombo)
  const initialArticle = initialEditId
    ? (articles.find((article) => article.id === initialEditId) ?? null)
    : null
  const initialRecipe = initialArticle
    ? (recipes.find(
        (recipe) => recipe.itemId === initialArticle.id && !recipe.variantId
      ) ?? null)
    : null
  const catalogAiEnabled = useFeature("catalog.ai")
  const availableTabs = useMemo(
    () => CATALOG_TABS.filter((item) => item !== "ia" || catalogAiEnabled),
    [catalogAiEnabled]
  )
  const aiItems = useMemo(
    () =>
      articles
        .filter((article) => !article.isArchived)
        .map((article) => ({
          id: article.id,
          name: article.name,
          description: article.description,
          category: article.category
            ? { id: article.category.id, name: article.category.name }
            : null,
        })),
    [articles]
  )
  const aiCategories = useMemo(
    () =>
      articleCategories.map((category) => ({
        id: category.id,
        name: category.name,
      })),
    [articleCategories]
  )

  // La pestaña se recuerda entre visitas (incluida la vuelta desde Cocina).
  const [tab, setTab] = usePersistentTab(
    "catalog-tab",
    availableTabs,
    initialArticle?.isCombo ? "combos" : "articulos"
  )
  const [showKpis, setShowKpis] = usePersistentBoolean("catalog-show-kpis")
  const [dialogOpen, setDialogOpen] = useState(
    Boolean(initialArticle) && canManage
  )
  // Se monta en el primer uso y se queda montado: cerrar por accidente no
  // borra lo que el usuario llevaba capturado.
  const [dialogMounted, setDialogMounted] = useState(
    Boolean(initialArticle) && canManage
  )
  // Fuerza un formulario limpio la próxima vez que se abra después de guardar.
  const [dialogEpoch, setDialogEpoch] = useState(0)
  const dialogSavedRef = useRef(false)
  const deepLinkTabRef = useRef(false)
  const [initialSaveAs, setInitialSaveAs] = useState<ProductSaveAs>(
    initialArticle?.isCombo ? "combo" : "article"
  )
  const [editingArticle, setEditingArticle] = useState<ArticleListItem | null>(
    initialArticle
  )
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(
    initialRecipe
  )
  const [producing, setProducing] = useState<Recipe | null>(null)

  // Enlaces profundos (`?edit=...`) abren el diálogo y dejan visible la
  // pestaña del tipo de artículo, aunque haya otra pestaña persistida.
  useEffect(() => {
    if (!initialArticle || deepLinkTabRef.current) return
    deepLinkTabRef.current = true
    setTab(initialArticle.isCombo ? "combos" : "articulos")
  }, [initialArticle, setTab])

  // `/catalog/ai` redirige aquí con `?tab=ia`.
  useEffect(() => {
    if (initialTab && (availableTabs as readonly string[]).includes(initialTab)) {
      setTab(initialTab)
    }
  }, [initialTab, availableTabs, setTab])

  const [importOpen, setImportOpen] = useState(false)
  // Confirmación de acciones destructivas sobre recetas.
  const [confirmRecipe, setConfirmRecipe] = useState<{
    kind: "unpublish" | "delete"
    recipe: Recipe
  } | null>(null)

  /**
   * Abre el diálogo conservando el borrador si se cerró sin guardar. Tras un
   * guardado sí se reinicia, para no mostrar los datos anteriores.
   */
  function prepareDialog() {
    if (dialogSavedRef.current) {
      dialogSavedRef.current = false
      setDialogEpoch((epoch) => epoch + 1)
    }

    setDialogMounted(true)
    setDialogOpen(true)
  }

  function openNewProduct(saveAs: ProductSaveAs) {
    setInitialSaveAs(saveAs)
    setEditingArticle(null)
    setEditingRecipe(null)
    prepareDialog()
  }

  /** Artículo vinculado o borrador archivado que comparte la entrada. */
  function articleOfRecipe(recipe: Recipe): ArticleListItem | null {
    if (recipe.itemId) {
      return articles.find((article) => article.id === recipe.itemId) ?? null
    }

    if (!recipe.catalogEntryId) return null

    return (
      articles.find(
        (article) => article.catalogEntryId === recipe.catalogEntryId
      ) ?? null
    )
  }

  function openRecipe(recipe: Recipe, publish = false) {
    setEditingRecipe(recipe)
    setEditingArticle(articleOfRecipe(recipe))
    setInitialSaveAs(
      recipe.producesIngredientId
        ? "ingredient"
        : publish || recipe.itemId
          ? "article"
          : "recipe"
    )
    prepareDialog()
  }

  function openArticle(article: ArticleListItem) {
    setEditingArticle(article)
    setEditingRecipe(
      recipes.find(
        (recipe) => recipe.itemId === article.id && !recipe.variantId
      ) ?? null
    )
    setInitialSaveAs("article")
    prepareDialog()
  }

  function openCombo(combo: ArticleListItem) {
    setEditingArticle(combo)
    setEditingRecipe(null)
    setInitialSaveAs("combo")
    prepareDialog()
  }

  function openComboById(comboId: string) {
    const combo = articles.find((article) => article.id === comboId)
    if (combo) openCombo(combo)
  }

  function toggleRecipeActive(recipe: Recipe) {
    rowForm.run(() =>
      updateRecipe(recipe.id, { isActive: !recipe.isActive }).then((result) => {
        if (result.ok) {
          toast.success(
            recipe.isActive ? "Receta desactivada" : "Receta activada"
          )
        }
        return result
      })
    )
  }

  function handleUnpublish(recipe: Recipe) {
    setConfirmRecipe({ kind: "unpublish", recipe })
  }

  function handleDeleteRecipe(recipe: Recipe) {
    if (recipe.itemId) {
      toast.error("Despublica la receta antes de eliminarla")
      return
    }

    setConfirmRecipe({ kind: "delete", recipe })
  }

  function handleDeleteRecipes(targets: Recipe[]): Promise<boolean> {
    const ids = targets.map((recipe) => recipe.id)

    return rowForm.run(() =>
      deleteRecipes(ids).then((result) => {
        if (result.ok) {
          toast.success(
            ids.length === 1
              ? "Receta eliminada"
              : `${result.data?.deletedCount ?? ids.length} recetas eliminadas`
          )
        } else {
          toast.error(result.message ?? "No se pudieron eliminar las recetas")
        }
        return result
      })
    )
  }

  /** Ejecuta la acción confirmada en el `AlertDialog`. */
  function confirmRecipeAction() {
    const pending = confirmRecipe
    if (!pending) return

    if (pending.kind === "unpublish") {
      rowForm.run(() =>
        unpublishRecipe(pending.recipe.id).then((result) => {
          if (result.ok) toast.success("Artículo desvinculado")
          return result
        })
      )
      return
    }

    rowForm.run(() =>
      deleteRecipe(pending.recipe.id).then((result) => {
        if (result.ok) toast.success("Receta eliminada")
        return result
      })
    )
  }

  function handleDeactivateArticle(article: ArticleListItem): Promise<boolean> {
    return rowForm.run(() =>
      deactivateItem(article.id).then((result) => {
        if (result.ok) {
          toast.success("Artículo desactivado")
        } else {
          toast.error(result.message ?? "No se pudo desactivar el artículo")
        }
        return result
      })
    )
  }

  function handleActivateArticle(article: ArticleListItem): Promise<boolean> {
    return rowForm.run(() =>
      activateItem(article.id).then((result) => {
        if (result.ok) {
          toast.success("Artículo activado")
        } else {
          toast.error(result.message ?? "No se pudo activar el artículo")
        }
        return result
      })
    )
  }

  function handleDeactivateCombo(combo: ArticleListItem): Promise<boolean> {
    return rowForm.run(() =>
      deactivateItem(combo.id).then((result) => {
        if (result.ok) {
          toast.success("Combo desactivado")
        } else {
          toast.error(result.message ?? "No se pudo desactivar el combo")
        }
        return result
      })
    )
  }

  function handleActivateCombo(combo: ArticleListItem): Promise<boolean> {
    return rowForm.run(() =>
      activateItem(combo.id).then((result) => {
        if (result.ok) {
          toast.success("Combo activado")
        } else {
          toast.error(result.message ?? "No se pudo activar el combo")
        }
        return result
      })
    )
  }

  function handleDeleteCombos(combos: ArticleListItem[]): Promise<boolean> {
    const ids = combos.map((combo) => combo.id)

    return rowForm.run(() =>
      deleteItems(ids).then((result) => {
        if (result.ok) {
          toast.success(
            ids.length === 1
              ? "Combo eliminado"
              : `${result.data?.deletedCount ?? ids.length} combos eliminados`
          )
        } else {
          toast.error(result.message ?? "No se pudieron eliminar los combos")
        }
        return result
      })
    )
  }

  function handleDeleteArticles(
    targets: ArticleListItem[]
  ): Promise<boolean> {
    const ids = targets.map((article) => article.id)

    return rowForm.run(() =>
      deleteItems(ids).then((result) => {
        if (result.ok) {
          toast.success(
            ids.length === 1
              ? "Artículo eliminado"
              : `${result.data?.deletedCount ?? ids.length} artículos eliminados`
          )
        } else {
          toast.error(result.message ?? "No se pudieron eliminar los artículos")
        }
        return result
      })
    )
  }

  return (
    <div
      data-tour="catalog-root"
      data-tour-has-categories={
        articleCategories.some(
          (category) => !category.isCore && category.isActive
        )
          ? "true"
          : "false"
      }
      className="@container/main flex flex-1 flex-col gap-4 px-4 py-6 lg:px-6"
    >
      <Tabs value={tab} onValueChange={setTab} className="gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList data-tour="catalog-tabs">
            <TabsTrigger
              type="button"
              value="articulos"
              data-tour="catalog-tab-articles"
            >
              <SoupIcon className="size-4" />
              Artículos
            </TabsTrigger>
            <TabsTrigger type="button" value="recetas">
              <BlenderIcon className="size-4" />
              Recetas
            </TabsTrigger>
            <TabsTrigger type="button" value="combos">
              <GroupIcon className="size-4" />
              Combos
            </TabsTrigger>
            <TabsTrigger
              type="button"
              value="categorias"
              data-tour="catalog-tab-categories"
            >
              <TagsIcon className="size-4" />
              Categorías
            </TabsTrigger>
            {catalogAiEnabled ? (
              <TabsTrigger type="button" value="ia">
                <WandSparklesIcon className="size-4" />
                Catálogo IA
              </TabsTrigger>
            ) : null}
          </TabsList>

          {tab === "categorias" || tab === "ia" ? null : (
            <div className="flex items-center gap-2">
              <Label
                htmlFor="catalog-show-kpis"
                className="text-sm font-normal"
              >
                Mostrar KPI&apos;s
              </Label>
              <Switch
                id="catalog-show-kpis"
                checked={showKpis}
                onCheckedChange={setShowKpis}
              />
            </div>
          )}
        </div>

        <TabsContent value="articulos" keepMounted>
          <div className="flex flex-col gap-4">
            {showKpis ? (
              <CatalogSummary
                mode="articles"
                recipes={recipes}
                articles={regularArticles}
                taxRate={taxRate}
                pricesIncludeTax={pricesIncludeTax}
              />
            ) : null}
            {rowForm.error ? (
              <p role="alert" className="text-sm text-destructive">
                {rowForm.error}
              </p>
            ) : null}
            <ArticlesTable
              articles={regularArticles}
              recipes={recipes}
              categories={articleCategories}
              canManage={canManage}
              taxRate={taxRate}
              pricesIncludeTax={pricesIncludeTax}
              onCreate={() => openNewProduct("article")}
              onEdit={openArticle}
              onActivate={handleActivateArticle}
              onDeactivate={handleDeactivateArticle}
              onDelete={handleDeleteArticles}
              onEditCombo={canManage ? openComboById : () => {}}
              onImportCsv={() => setImportOpen(true)}
            />
          </div>
        </TabsContent>

        <TabsContent value="recetas" keepMounted>
          <div className="flex flex-col gap-4">
            {showKpis ? (
              <CatalogSummary
                mode="recipes"
                recipes={recipes}
                articles={articles}
                taxRate={taxRate}
                pricesIncludeTax={pricesIncludeTax}
              />
            ) : null}
            {rowForm.error ? (
              <p role="alert" className="text-sm text-destructive">
                {rowForm.error}
              </p>
            ) : null}
            <RecipesTable
              recipes={recipes}
              articles={articles}
              categories={recipeCategories}
              canManage={canManage}
              taxRate={taxRate}
              pricesIncludeTax={pricesIncludeTax}
              onCreate={() => openNewProduct("recipe")}
              onEdit={(recipe) => openRecipe(recipe)}
              onPublish={(recipe) => openRecipe(recipe, true)}
              onUnpublish={handleUnpublish}
              onProduce={(recipe) => setProducing(recipe)}
              onToggleActive={toggleRecipeActive}
              onDelete={handleDeleteRecipe}
              onDeleteMany={handleDeleteRecipes}
              onEditCombo={canManage ? openComboById : () => {}}
            />
          </div>
        </TabsContent>

        <TabsContent value="combos" keepMounted>
          <div className="flex flex-col gap-4">
            {showKpis ? (
              <CombosSummary
                combos={visibleArticles.filter((article) => article.isCombo)}
                recipes={recipes}
              />
            ) : null}
            <CombosTable
              combos={visibleArticles.filter((article) => article.isCombo)}
              recipes={recipes}
              canManage={canManage}
              onCreate={() => openNewProduct("combo")}
              onEdit={openCombo}
              onActivate={handleActivateCombo}
              onDeactivate={handleDeactivateCombo}
              onDelete={handleDeleteCombos}
            />
          </div>
        </TabsContent>

        <TabsContent value="categorias" keepMounted>
          <CategoriesTab
            categories={articleCategories}
            canManage={canManage}
          />
        </TabsContent>

        {catalogAiEnabled ? (
          <TabsContent value="ia">
            <CatalogAiClient
              items={aiItems}
              categories={aiCategories}
              initialProposals={initialProposals}
            />
          </TabsContent>
        ) : null}
      </Tabs>

      {canManage && dialogMounted ? (
        <ProductDialog
          key={`${editingArticle?.id ?? editingRecipe?.id ?? "new"}-${dialogEpoch}`}
          open={dialogOpen}
          onOpenChange={(open) => {
            if (!open) {
              setDialogOpen(false)
              if (
                initialEditId &&
                window.location.search.includes("edit=")
              ) {
                window.history.replaceState(
                  window.history.state,
                  "",
                  "/catalog"
                )
              }
            }
          }}
          article={editingArticle}
          recipe={editingRecipe}
          initialSaveAs={initialSaveAs}
          categories={articleCategories}
          recipeCategories={recipeCategories}
          ingredientCategories={ingredientCategories}
          ingredients={ingredients}
          optionGroups={optionGroups}
          optionPresets={optionPresets}
          products={articles.filter(
            (article) => !article.isCombo && !article.isArchived
          )}
          taxRate={taxRate}
          pricesIncludeTax={pricesIncludeTax}
          businessPrepMinutes={businessPrepMinutes}
          onSaveSuccess={() => {
            dialogSavedRef.current = true
            window.dispatchEvent(new Event("np:article-saved"))
          }}
          onSaved={(saveAs) => {
            setTab(
              saveAs === "combo"
                ? "combos"
                : saveAs === "article"
                  ? "articulos"
                  : "recetas"
            )

            if (saveAs === "article") {
              window.dispatchEvent(new Event("np:article-created"))
            }
          }}
        />
      ) : null}

      {canManage && producing ? (
        <ProduceDialog
          open
          onOpenChange={(open) => {
            if (!open) setProducing(null)
          }}
          recipe={producing}
          branchName={branch?.name ?? null}
        />
      ) : null}

      {canManage ? (
        <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
      ) : null}

      <AlertDialog
        open={confirmRecipe !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmRecipe(null)
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia
              className={
                confirmRecipe?.kind === "delete"
                  ? "bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive"
                  : undefined
              }
            >
              {confirmRecipe?.kind === "delete" ? (
                <Trash2Icon />
              ) : (
                <UnlinkIcon />
              )}
            </AlertDialogMedia>
            <AlertDialogTitle>
              {confirmRecipe?.kind === "delete"
                ? "Eliminar receta"
                : "Quitar de artículos"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmRecipe?.kind === "delete"
                ? `¿Eliminar la receta «${confirmRecipe.recipe.name}»? Esta acción no se puede deshacer.`
                : `¿Quitar «${confirmRecipe?.recipe.name ?? ""}» de artículos? La receta seguirá existiendo.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant={
                confirmRecipe?.kind === "delete" ? "destructive" : "default"
              }
              onClick={confirmRecipeAction}
            >
              {confirmRecipe?.kind === "delete" ? "Eliminar" : "Quitar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
