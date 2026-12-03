"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { BookOpenIcon, TagsIcon, TriangleAlertIcon } from "lucide-react"
import { toast } from "sonner"

import { setCoreCategoryGroupActive } from "@/app/(app)/settings/actions"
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
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { FieldError } from "@/components/ui/field"
import { Switch } from "@/components/ui/switch"
import { useActionForm } from "@/hooks/use-action-form"
import type { Category, CategoryKind } from "@/lib/catalog"

function CategoryGroupCard({
  title,
  description,
  categories,
  kind,
  canManage,
  pending,
  onToggle,
}: {
  title: string
  description: string
  categories: Category[]
  kind: CategoryKind
  canManage: boolean
  pending: boolean
  onToggle: (kind: CategoryKind, checked: boolean) => void
}) {
  const allActive =
    categories.length > 0 && categories.every((category) => category.isActive)
  const anyActive = categories.some((category) => category.isActive)
  const countKey = kind === "ARTICLE" ? "items" : "recipes"
  const usage = categories.reduce(
    (total, category) => total + (category._count[countKey] ?? 0),
    0
  )
  const noun = kind === "ARTICLE" ? "artículo" : "receta"
  const Icon = kind === "ARTICLE" ? TagsIcon : BookOpenIcon

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="size-4" />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
        <CardAction>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {allActive ? "Activas" : anyActive ? "Parciales" : "Inactivas"}
            </span>
            <Switch
              aria-label={`${allActive ? "Desactivar" : "Activar"} ${title.toLowerCase()}`}
              data-tour={
                kind === "ARTICLE"
                  ? "core-article-categories-toggle"
                  : undefined
              }
              checked={allActive}
              disabled={!canManage || pending || categories.length === 0}
              onCheckedChange={(checked) => onToggle(kind, checked)}
            />
          </div>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <p className="text-xs text-muted-foreground">
          {categories.length} categoría{categories.length === 1 ? "" : "s"} ·{" "}
          {usage} {noun}
          {usage === 1 ? "" : "s"} con categoría core
        </p>

        <div className="flex flex-wrap gap-1.5">
          {categories.map((category) => (
            <Badge
              key={category.id}
              variant={category.isActive ? "secondary" : "outline"}
            >
              {category.name}
            </Badge>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export function CatalogCategoriesCard({
  articleCategories,
  recipeCategories,
  canManage,
}: {
  articleCategories: Category[]
  recipeCategories: Category[]
  canManage: boolean
}) {
  const router = useRouter()
  const form = useActionForm(() => router.refresh())
  const [confirmToggle, setConfirmToggle] = useState<{
    kind: CategoryKind
    message: string
  } | null>(null)

  const coreArticles = articleCategories.filter((category) => category.isCore)
  const coreRecipes = recipeCategories.filter((category) => category.isCore)

  function applyToggle(kind: CategoryKind, checked: boolean) {
    form.run(() =>
      setCoreCategoryGroupActive(kind, checked).then((result) => {
        if (result.ok) {
          toast.success(
            checked ? "Categorías activadas" : "Categorías desactivadas"
          )

          if (kind === "ARTICLE") {
            window.dispatchEvent(new Event("np:core-categories-updated"))
          }
        }
        return result
      })
    )
  }

  function handleToggle(kind: CategoryKind, checked: boolean) {
    if (checked) {
      applyToggle(kind, true)
      return
    }

    const categories = kind === "ARTICLE" ? coreArticles : coreRecipes
    const countKey = kind === "ARTICLE" ? "items" : "recipes"
    const usage = categories.reduce(
      (total, category) => total + (category._count[countKey] ?? 0),
      0
    )
    const noun = kind === "ARTICLE" ? "artículo(s)" : "receta(s)"
    const label = kind === "ARTICLE" ? "artículos" : "recetas"

    setConfirmToggle({
      kind,
      message:
        usage > 0
          ? `¿Desactivar todas las categorías de ${label}? Se quitará la categoría a ${usage} ${noun}.`
          : `¿Desactivar todas las categorías de ${label}?`,
    })
  }

  return (
    <>
      <CategoryGroupCard
        title="Categorías de artículos core"
        description="Se aplican a los artículos vendibles del catálogo."
        categories={coreArticles}
        kind="ARTICLE"
        canManage={canManage}
        pending={form.pending}
        onToggle={handleToggle}
      />

      <CategoryGroupCard
        title="Categorías de recetas core"
        description="Se aplican a recetas y preparaciones."
        categories={coreRecipes}
        kind="RECIPE"
        canManage={canManage}
        pending={form.pending}
        onToggle={handleToggle}
      />

      {!canManage ? (
        <p className="text-xs text-muted-foreground">
          Solo un administrador o encargado de catálogo puede cambiar las
          categorías.
        </p>
      ) : null}

      {form.error ? <FieldError>{form.error}</FieldError> : null}

      <AlertDialog
        open={confirmToggle !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmToggle(null)
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive">
              <TriangleAlertIcon />
            </AlertDialogMedia>
            <AlertDialogTitle>Desactivar categorías</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmToggle?.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (confirmToggle) applyToggle(confirmToggle.kind, false)
              }}
            >
              Desactivar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
