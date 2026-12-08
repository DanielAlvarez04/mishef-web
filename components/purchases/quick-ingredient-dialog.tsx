"use client"

import * as React from "react"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"

import { createPurchaseIngredient } from "@/app/(app)/purchases/actions"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  UNIT_SELECT_ITEMS,
  type UnitCode,
} from "@/lib/catalog"
import type { PurchaseIngredient } from "@/lib/purchases"

export function QuickIngredientDialog({
  open,
  onOpenChange,
  defaultName,
  defaultUnit,
  defaultCost,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultName: string
  defaultUnit: UnitCode
  defaultCost?: number
  onCreated: (ingredient: PurchaseIngredient) => void
}) {
  const [name, setName] = React.useState(defaultName)
  const [unit, setUnit] = React.useState<UnitCode>(defaultUnit)
  const [cost, setCost] = React.useState(
    defaultCost && defaultCost > 0 ? defaultCost.toFixed(2) : ""
  )
  const [pending, startTransition] = React.useTransition()

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = name.trim()

    if (!trimmed) {
      toast.error("Escribe el nombre del insumo")
      return
    }

    startTransition(async () => {
      const result = await createPurchaseIngredient({
        name: trimmed,
        displayUnit: unit,
        unitCost: cost.trim() ? Number(cost) : undefined,
        currentStock: 0,
      })

      if (!result.ok || !result.data?.id) {
        toast.error(result.message ?? "No se pudo crear el insumo")
        return
      }

      toast.success("Insumo creado")
      onCreated({ id: result.data.id, name: trimmed, displayUnit: unit })
      onOpenChange(false)
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm" mobile="full">
        <DialogHeader>
          <DialogTitle>Nuevo insumo</DialogTitle>
          <DialogDescription>
            Se crea desde esta línea del ticket y se asigna automáticamente.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor="quick-ingredient-name" required>
              Nombre
            </FieldLabel>
            <Input
              id="quick-ingredient-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ej. Refresco 600 ml"
              required
            />
            <FieldDescription>
              Usa un insumo por presentación: 600 ml y 1 L son insumos
              distintos.
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="quick-ingredient-unit">
              Unidad de captura
            </FieldLabel>
            <Select
              name="displayUnit"
              items={UNIT_SELECT_ITEMS}
              value={unit}
              onValueChange={(value) => setUnit((value ?? "UNIT") as UnitCode)}
            >
              <SelectTrigger id="quick-ingredient-unit">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {UNIT_SELECT_ITEMS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="quick-ingredient-cost">
              Costo por unidad
            </FieldLabel>
            <Input
              id="quick-ingredient-cost"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={cost}
              onChange={(event) => setCost(event.target.value)}
              placeholder="0.00"
            />
          </Field>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2Icon className="animate-spin" /> : null}
              Crear insumo
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
