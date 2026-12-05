"use client"

import * as React from "react"
import {
  BlenderIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  Trash2Icon,
  Undo2Icon,
  UploadIcon,
  XIcon,
} from "lucide-react"
import type { RowSelectionState } from "@tanstack/react-table"
import { toast } from "sonner"

import {
  DataTable,
  DATA_TABLE_ALL,
  type DataTableFilter,
} from "@/components/data-table/data-table"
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
import { Button } from "@/components/ui/button"
import {
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuGroupLabel,
  ContextMenuItem,
  ContextMenuSeparator,
} from "@/components/ui/context-menu"
import type { ArticleListItem, Category, Recipe } from "@/lib/catalog"

import {
  RECIPE_COLUMN_LABELS,
  createRecipeColumns,
} from "./recipes-columns"
import { useMoney } from "@/lib/currency"

export function RecipesTable({
  recipes,
  articles,
  categories,
  canManage,
  taxRate,
  pricesIncludeTax = true,
  onCreate,
  onEdit,
  onPublish,
  onUnpublish,
  onProduce,
  onToggleActive,
  onDelete,
  onDeleteMany,
  onEditCombo,
}: {
  recipes: Recipe[]
  /** Artículos (incluidos los borradores) para precios y presentaciones. */
  articles: ArticleListItem[]
  categories: Category[]
  canManage: boolean
  /** Tasa de IVA por defecto de la organización (fracción). */
  taxRate: string
  /** `true`: los precios del catálogo incluyen impuesto. */
  pricesIncludeTax?: boolean
  onCreate: () => void
  onEdit: (recipe: Recipe) => void
  onPublish: (recipe: Recipe) => void
  onUnpublish: (recipe: Recipe) => void
  onProduce: (recipe: Recipe) => void
  onToggleActive: (recipe: Recipe) => void
  onDelete: (recipe: Recipe) => void
  /** Elimina varias recetas no publicadas. */
  onDeleteMany: (recipes: Recipe[]) => Promise<boolean>
  /** Abre el combo indicado para editarlo. */
  onEditCombo: (comboId: string) => void
}) {
  const money = useMoney()
  const [globalFilter, setGlobalFilter] = React.useState("")
  const [categoryFilter, setCategoryFilter] =
    React.useState<string>(DATA_TABLE_ALL)
  const [publication, setPublication] = React.useState<string>(DATA_TABLE_ALL)
  const [produces, setProduces] = React.useState<string>(DATA_TABLE_ALL)
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({})
  const [pendingBulkDelete, setPendingBulkDelete] = React.useState<Recipe[] | null>(
    null
  )
  const [bulkBusy, setBulkBusy] = React.useState(false)

  const filtered = React.useMemo(() => {
    const term = globalFilter.trim().toLowerCase()

    return recipes.filter((recipe) => {
      if (term && !recipe.name.toLowerCase().includes(term)) return false
      if (
        categoryFilter !== DATA_TABLE_ALL &&
        recipe.categoryId !== categoryFilter
      ) {
        return false
      }
      if (publication === "published" && !recipe.itemId) return false
      if (publication === "standalone" && recipe.itemId) return false
      if (produces === "yes" && !recipe.producesIngredient) return false
      if (produces === "no" && recipe.producesIngredient) return false
      return true
    })
  }, [recipes, globalFilter, categoryFilter, publication, produces])

  // La selección puede incluir recetas fuera del filtro actual; las acciones
  // masivas deben operar sobre todo lo seleccionado.
  const selected = React.useMemo(
    () => recipes.filter((recipe) => rowSelection[recipe.id]),
    [recipes, rowSelection]
  )
  const selectedCount = selected.length

  const allRecipesSelected =
    recipes.length > 0 && recipes.every((recipe) => rowSelection[recipe.id])
  const someRecipesSelected = recipes.some(
    (recipe) => rowSelection[recipe.id]
  )

  /** Selecciona todas las recetas de la tabla, aunque no pasen los filtros. */
  const selectAllRecipes = React.useCallback(() => {
    setRowSelection(
      Object.fromEntries(recipes.map((recipe) => [recipe.id, true]))
    )
  }, [recipes])

  /** Limpia toda la selección, incluida la que quedó fuera del filtro. */
  const clearSelection = React.useCallback(() => {
    setRowSelection({})
  }, [])

  const filters: DataTableFilter[] = []

  if (categories.length > 0) {
    filters.push({
      id: "category",
      ariaLabel: "Filtrar por categoría",
      placeholder: "Categoría",
      allLabel: "Todas las categorías",
      value: categoryFilter,
      onValueChange: setCategoryFilter,
      options: [
        { value: DATA_TABLE_ALL, label: "Todas las categorías" },
        ...categories.map((category) => ({
          value: category.id,
          label: category.name,
        })),
      ],
    })
  }

  filters.push(
    {
      id: "publication",
      ariaLabel: "Filtrar por publicación",
      placeholder: "Publicación",
      allLabel: "Todos",
      value: publication,
      onValueChange: setPublication,
      options: [
        { value: DATA_TABLE_ALL, label: "Todos" },
        { value: "published", label: "Publicadas como artículo" },
        { value: "standalone", label: "Solo receta" },
      ],
    },
    {
      id: "produces",
      ariaLabel: "Filtrar por insumo producido",
      placeholder: "Produce insumo",
      allLabel: "Todos",
      value: produces,
      onValueChange: setProduces,
      options: [
        { value: DATA_TABLE_ALL, label: "Todos" },
        { value: "yes", label: "Producen insumo" },
        { value: "no", label: "No producen insumo" },
      ],
    }
  )

  const activeFilterCount =
    (globalFilter.trim() ? 1 : 0) +
    (categoryFilter !== DATA_TABLE_ALL ? 1 : 0) +
    (publication !== DATA_TABLE_ALL ? 1 : 0) +
    (produces !== DATA_TABLE_ALL ? 1 : 0)

  const clearFilters = React.useCallback(() => {
    setGlobalFilter("")
    setCategoryFilter(DATA_TABLE_ALL)
    setPublication(DATA_TABLE_ALL)
    setProduces(DATA_TABLE_ALL)
  }, [])

  const requestBulkDelete = React.useCallback(() => {
    if (selected.length === 0) return

    if (selected.some((recipe) => recipe.itemId)) {
      toast.error("Despublica las recetas publicadas antes de eliminarlas")
      return
    }

    setPendingBulkDelete(selected)
  }, [selected])

  async function confirmBulkDelete() {
    if (!pendingBulkDelete) return

    setBulkBusy(true)
    const ok = await onDeleteMany(pendingBulkDelete)
    setBulkBusy(false)

    if (ok) {
      setPendingBulkDelete(null)
      setRowSelection({})
    }
  }

  const columns = React.useMemo(
    () =>
      createRecipeColumns(
        {
          onEdit,
          onPublish,
          onUnpublish,
          onProduce,
          onToggleActive,
          onDelete,
          onEditCombo,
          canManage,
          isPending: () => false,
        },
        {
          selectable: canManage,
          articles,
          taxRate,
          pricesIncludeTax,
          money,
          selectAll: selectAllRecipes,
          clearSelection,
          allSelected: allRecipesSelected,
          someSelected: someRecipesSelected,
        }
      ),
    [
      onEdit,
      onPublish,
      onUnpublish,
      onProduce,
      onToggleActive,
      onDelete,
      onEditCombo,
      canManage,
      articles,
      taxRate,
      pricesIncludeTax,
      money,
      selectAllRecipes,
      clearSelection,
      allRecipesSelected,
      someRecipesSelected,
    ]
  )

  return (
    <>
      <DataTable
        idPrefix="recipes"
      data={filtered}
      columns={columns}
      getRowId={(recipe) => recipe.id}
      pageResetKey={`${globalFilter}|${categoryFilter}|${publication}|${produces}`}
      rowSelection={rowSelection}
      onRowSelectionChange={setRowSelection}
      enableRowSelection={canManage}
      tableClassName="[&_td]:py-1.5"
      initialSorting={[{ id: "name", desc: false }]}
      search={{
        label: "Buscar receta",
        placeholder: "Buscar por nombre",
        value: globalFilter,
        onValueChange: setGlobalFilter,
      }}
      filters={filters}
      activeFilterCount={activeFilterCount}
      onClearFilters={clearFilters}
      selectionActions={
        canManage && selectedCount > 0 ? (
          <Button
            variant="destructive"
            onClick={requestBulkDelete}
            disabled={bulkBusy}
          >
            <Trash2Icon />
            {bulkBusy ? "Eliminando…" : `Eliminar ${selectedCount}`}
          </Button>
        ) : null
      }
      showColumnToggle={canManage}
      columnLabels={RECIPE_COLUMN_LABELS}
      actions={
        canManage ? (
          <Button onClick={onCreate} className="min-w-0">
            <PlusIcon className="size-4 shrink-0" />
            <span className="truncate">Nuevo producto</span>
          </Button>
        ) : null
      }
      rowContextMenu={(recipe) => (
        <ContextMenuContent align="end">
          <ContextMenuGroup>
            <ContextMenuGroupLabel>Acciones</ContextMenuGroupLabel>
            <ContextMenuItem onClick={() => onEdit(recipe)}>
              <PencilIcon />
              Editar receta
            </ContextMenuItem>
            {recipe.producesIngredient ? (
              <ContextMenuItem onClick={() => onProduce(recipe)}>
                <PlayIcon />
                Producir lote
              </ContextMenuItem>
            ) : null}
            {recipe.itemId ? (
              <ContextMenuItem onClick={() => onUnpublish(recipe)}>
                <Undo2Icon />
                Quitar artículo
              </ContextMenuItem>
            ) : recipe.producesIngredient ? null : (
              <ContextMenuItem onClick={() => onPublish(recipe)}>
                <UploadIcon />
                Publicar como artículo
              </ContextMenuItem>
            )}
          </ContextMenuGroup>
          {canManage ? (
            <>
              <ContextMenuSeparator />
              <ContextMenuItem
                variant="destructive"
                onClick={() => onDelete(recipe)}
              >
                <Trash2Icon />
                Eliminar
              </ContextMenuItem>
            </>
          ) : null}
        </ContextMenuContent>
      )}
      emptyState={
        <div className="flex flex-col items-center gap-1 text-muted-foreground">
          <BlenderIcon className="size-6" />
          <p>Todavía no hay recetas. Crea la primera para empezar.</p>
        </div>
      }
      filteredEmptyState={
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <BlenderIcon className="size-6" />
          <p>No hay recetas que coincidan con los filtros.</p>
          <Button variant="outline" size="sm" onClick={clearFilters}>
            <XIcon className="size-4" />
            Limpiar filtros
          </Button>
        </div>
      }
      summary={
        <>
          {filtered.length} receta{filtered.length === 1 ? "" : "s"}
          {selectedCount > 0 ? ` · ${selectedCount} seleccionada(s)` : ""}
          {activeFilterCount > 0 ? " (filtradas)" : ""}.
        </>
      }
      />

      <AlertDialog
        open={pendingBulkDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingBulkDelete(null)
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive">
              <Trash2Icon />
            </AlertDialogMedia>
            <AlertDialogTitle>
              ¿Eliminar {pendingBulkDelete?.length ?? 0} recetas?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminarán definitivamente las recetas seleccionadas. Si alguna
              está publicada como artículo, primero debes despublicarla. Esta
              acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkBusy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => void confirmBulkDelete()}
              disabled={bulkBusy}
            >
              {bulkBusy ? "Eliminando…" : "Eliminar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
