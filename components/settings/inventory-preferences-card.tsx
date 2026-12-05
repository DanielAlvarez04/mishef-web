"use client"

import { useRouter } from "next/navigation"
import { useState, type ReactNode } from "react"
import { PackageIcon, TriangleAlertIcon } from "lucide-react"
import { toast } from "sonner"

import { setCoreIngredientCategoriesActive } from "@/app/(app)/settings/actions"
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
import { FieldError } from "@/components/ui/field"
import { Switch } from "@/components/ui/switch"
import { useActionForm } from "@/hooks/use-action-form"
import type { IngredientCategory } from "@/lib/catalog"

function PreferenceRow({
  icon,
  title,
  description,
  checked,
  disabled,
  onCheckedChange,
}: {
  icon: ReactNode
  title: string
  description: string
  checked: boolean
  disabled: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 text-muted-foreground">{icon}</span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-sm font-medium">{title}</p>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="text-xs text-muted-foreground">
          {checked ? "Activo" : "Inactivo"}
        </span>
        <Switch
          aria-label={title}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onCheckedChange}
        />
      </div>
    </div>
  )
}

export function InventoryPreferencesCard({
  categories,
  canManage,
}: {
  categories: IngredientCategory[]
  canManage: boolean
}) {
  const router = useRouter()
  const form = useActionForm(() => router.refresh())
  const [confirmDisableCategories, setConfirmDisableCategories] =
    useState(false)

  const coreCategories = categories.filter((category) => category.isCore)
  const allActive =
    coreCategories.length > 0 &&
    coreCategories.every((category) => category.isActive)

  function applyCategoriesToggle(checked: boolean) {
    form.run(() =>
      setCoreIngredientCategoriesActive(checked).then((result) => {
        if (result.ok) {
          toast.success(
            checked
              ? "Categorías de inventario activadas"
              : "Categorías de inventario desactivadas"
          )
        }
        return result
      })
    )
  }

  function handleCategoriesToggle(checked: boolean) {
    if (!checked) {
      setConfirmDisableCategories(true)
      return
    }

    applyCategoriesToggle(true)
  }

  return (
    <>
      <PreferenceRow
        icon={<PackageIcon className="size-4" />}
        title="Categorías de inventario"
        description={
          coreCategories.length > 0
            ? `${coreCategories.length} categorías core compartidas para clasificar insumos.`
            : "No hay categorías core disponibles."
        }
        checked={allActive}
        disabled={!canManage || form.pending || coreCategories.length === 0}
        onCheckedChange={handleCategoriesToggle}
      />

      {!canManage ? (
        <p className="text-xs text-muted-foreground">
          Solo un administrador o encargado de inventario puede cambiar esta
          preferencia.
        </p>
      ) : null}

      {form.error ? <FieldError>{form.error}</FieldError> : null}

      <AlertDialog
        open={confirmDisableCategories}
        onOpenChange={setConfirmDisableCategories}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive">
              <TriangleAlertIcon />
            </AlertDialogMedia>
            <AlertDialogTitle>Desactivar categorías</AlertDialogTitle>
            <AlertDialogDescription>
              ¿Desactivar todas las categorías core de inventario? Se quitarán
              de los insumos que las usen y no podrás clasificar insumos nuevos
              hasta reactivarlas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => applyCategoriesToggle(false)}
            >
              Desactivar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
