"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2Icon, PlusIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"

import {
  createPurchase,
  type PurchaseItemInput,
} from "@/app/(app)/purchases/actions"
import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { DatePicker } from "@/components/ui/date-picker"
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
import { Textarea } from "@/components/ui/textarea"
import {
  UNIT_CODES,
  convertUnitValue,
  unitLabel,
  type UnitCode,
} from "@/lib/catalog"
import { todayISO } from "@/lib/date"
import type { PurchaseIngredient, Supplier } from "@/lib/purchases"
import { QuickIngredientDialog } from "./quick-ingredient-dialog"
import { QuickSupplierDialog } from "./quick-supplier-dialog"

interface DraftLine {
  key: string
  rawDescription: string
  ingredientId: string
  sourceQuantity: string
  sourceUnit: UnitCode
  aliasQuantity: string
  aliasUnit: UnitCode
  lineTotalGross: string
}

const money = new Intl.NumberFormat("es-MX", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const precise = new Intl.NumberFormat("es-MX", {
  maximumFractionDigits: 6,
})

function emptyLine(): DraftLine {
  return {
    key: `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    rawDescription: "",
    ingredientId: "",
    sourceQuantity: "1",
    sourceUnit: "UNIT",
    aliasQuantity: "1",
    aliasUnit: "UNIT",
    lineTotalGross: "0",
  }
}

function inventoryQuantity(line: DraftLine): number {
  const source = Number(line.sourceQuantity)
  const factor = Number(line.aliasQuantity)
  if (!Number.isFinite(source) || source <= 0) return 0
  if (!Number.isFinite(factor) || factor <= 0) return 0
  return source * factor
}

function defaultFactor(from: UnitCode, to: UnitCode): string {
  const converted = convertUnitValue(1, from, to)
  return converted === null ? "1" : String(converted)
}

export function PurchaseDialog({
  open,
  onOpenChange,
  suppliers,
  ingredients,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  suppliers: Supplier[]
  ingredients: PurchaseIngredient[]
  onCreated?: (purchaseId: string) => void
}) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const [availableSuppliers, setAvailableSuppliers] = React.useState(suppliers)
  const [availableIngredients, setAvailableIngredients] =
    React.useState(ingredients)
  const [supplierId, setSupplierId] = React.useState("")
  const [folio, setFolio] = React.useState("")
  const [subtotal, setSubtotal] = React.useState("")
  const [tax, setTax] = React.useState("")
  const [total, setTotal] = React.useState("")
  const [notes, setNotes] = React.useState("")
  const [lines, setLines] = React.useState<DraftLine[]>([emptyLine()])
  const [supplierDialogOpen, setSupplierDialogOpen] = React.useState(false)
  const [ingredientTarget, setIngredientTarget] = React.useState<string | null>(
    null
  )

  const supplierOptions = availableSuppliers.map((supplier) => ({
    value: supplier.id,
    label: supplier.name,
  }))
  const selectedSupplier =
    supplierOptions.find((option) => option.value === supplierId) ?? null
  const ingredientOptions = availableIngredients.map((ingredient) => ({
    value: ingredient.id,
    label: ingredient.name,
  }))
  const ingredientTargetLine =
    lines.find((line) => line.key === ingredientTarget) ?? null
  const linesTotal = lines.reduce(
    (sum, line) => sum + (Number(line.lineTotalGross) || 0),
    0
  )

  function updateLine(key: string, patch: Partial<DraftLine>) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line))
    )
  }

  function selectIngredient(key: string, ingredientId: string) {
    const line = lines.find((current) => current.key === key)
    const ingredient = availableIngredients.find(
      (current) => current.id === ingredientId
    )

    updateLine(key, {
      ingredientId,
      ...(line && ingredient
        ? {
            aliasUnit: ingredient.displayUnit,
            aliasQuantity: defaultFactor(
              line.sourceUnit,
              ingredient.displayUnit
            ),
          }
        : {}),
    })
  }

  function handleSupplierCreated(supplier: Supplier) {
    setAvailableSuppliers((current) => [...current, supplier])
    setSupplierId(supplier.id)
  }

  function handleIngredientCreated(ingredient: PurchaseIngredient) {
    setAvailableIngredients((current) => [...current, ingredient])

    if (!ingredientTarget) return

    const line = lines.find((current) => current.key === ingredientTarget)

    updateLine(ingredientTarget, {
      ingredientId: ingredient.id,
      aliasUnit: ingredient.displayUnit,
      aliasQuantity: line
        ? defaultFactor(line.sourceUnit, ingredient.displayUnit)
        : "1",
    })
    setIngredientTarget(null)
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const totalValue = Number(total)

    if (!Number.isFinite(totalValue) || totalValue <= 0) {
      toast.error("Escribe el total de la compra")
      return
    }

    if (lines.length === 0) {
      toast.error("Agrega al menos una línea")
      return
    }

    const items: PurchaseItemInput[] = []

    for (const line of lines) {
      const description = line.rawDescription.trim()

      if (!description) {
        toast.error("Cada línea necesita una descripción")
        return
      }

      if (!line.ingredientId) {
        toast.error(`Asigna un insumo a "${description}"`)
        return
      }

      if (
        Number(line.sourceQuantity) <= 0 ||
        Number(line.aliasQuantity) <= 0 ||
        inventoryQuantity(line) <= 0
      ) {
        toast.error(`Revisa la cantidad de "${description}"`)
        return
      }

      const quantity = Number(inventoryQuantity(line).toFixed(4))

      items.push({
        rawDescription: description,
        ingredientId: line.ingredientId,
        quantity,
        unit: line.aliasUnit,
        sourceQuantity: Number(line.sourceQuantity),
        sourceUnit: line.sourceUnit,
        aliasQuantity: Number(line.aliasQuantity),
        aliasUnit: line.aliasUnit,
        unitCostGross: Number(
          ((Number(line.lineTotalGross) || 0) / quantity).toFixed(6)
        ),
        lineTotalGross: Number(line.lineTotalGross) || 0,
        mappingSource: "MANUAL",
      })
    }

    startTransition(async () => {
      const form = new FormData(event.currentTarget)
      const purchasedAt = String(form.get("purchasedAt") ?? todayISO())

      const result = await createPurchase({
        supplierId: supplierId || null,
        folio: folio.trim() || null,
        purchasedAt: `${purchasedAt}T12:00:00.000Z`,
        subtotal: subtotal.trim() ? Number(subtotal) : undefined,
        tax: tax.trim() ? Number(tax) : undefined,
        total: totalValue,
        notes: notes.trim() || null,
        items,
      })

      if (!result.ok || !result.data) {
        toast.error(result.message ?? "No se pudo crear la compra")
        return
      }

      toast.success("Compra creada. Revísala y apruébala.")
      onOpenChange(false)

      if (onCreated) {
        onCreated(result.data.id)
        return
      }

      router.push(`/finance?tab=gastos&purchase=${result.data.id}`)
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0! sm:max-w-5xl"
        mobile="full"
      >
        <form
          onSubmit={submit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="scroll-fade-y no-scrollbar min-h-0 flex-1 overflow-y-auto p-6">
            <div className="grid gap-6">
              <DialogHeader>
                <DialogTitle>Nueva compra de inventario</DialogTitle>
                <DialogDescription>
                  Captura las líneas del ticket o de la factura. La compra queda
                  por revisar antes de mover el inventario.
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="purchase-date">Fecha</FieldLabel>
                  <DatePicker
                    id="purchase-date"
                    name="purchasedAt"
                    defaultValue={todayISO()}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="purchase-supplier">Proveedor</FieldLabel>
                  <Combobox
                    items={supplierOptions}
                    value={selectedSupplier}
                    onValueChange={(next) =>
                      setSupplierId(next?.value ?? "")
                    }
                    isItemEqualToValue={(item, current) =>
                      item.value === current.value
                    }
                  >
                    <ComboboxInput
                      id="purchase-supplier"
                      placeholder="Buscar proveedor…"
                      showClear={Boolean(supplierId)}
                      className="w-full"
                    />
                    <ComboboxContent>
                      <ComboboxEmpty>Sin proveedores</ComboboxEmpty>
                      <ComboboxList>
                        {(item: { value: string; label: string }) => (
                          <ComboboxItem key={item.value} value={item}>
                            {item.label}
                          </ComboboxItem>
                        )}
                      </ComboboxList>
                    </ComboboxContent>
                  </Combobox>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="self-start px-0"
                    onClick={() => setSupplierDialogOpen(true)}
                  >
                    <PlusIcon data-icon="inline-start" />
                    Crear proveedor
                  </Button>
                  {!supplierId ? (
                    <FieldDescription>
                      Sin proveedor no se guardará el alias del producto.
                    </FieldDescription>
                  ) : null}
                </Field>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="purchase-folio">Folio</FieldLabel>
                  <Input
                    id="purchase-folio"
                    value={folio}
                    onChange={(event) => setFolio(event.target.value)}
                    placeholder="Folio del ticket o factura"
                    maxLength={80}
                  />
                </Field>
                <div className="grid grid-cols-3 gap-2">
                  <Field>
                    <FieldLabel htmlFor="purchase-subtotal">
                      Subtotal
                    </FieldLabel>
                    <Input
                      id="purchase-subtotal"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={subtotal}
                      onChange={(event) => setSubtotal(event.target.value)}
                      placeholder="0.00"
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="purchase-tax">IVA</FieldLabel>
                    <Input
                      id="purchase-tax"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={tax}
                      onChange={(event) => setTax(event.target.value)}
                      placeholder="0.00"
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="purchase-total" required>
                      Total
                    </FieldLabel>
                    <Input
                      id="purchase-total"
                      type="number"
                      inputMode="decimal"
                      min="0.01"
                      step="0.01"
                      value={total}
                      onChange={(event) => setTotal(event.target.value)}
                      placeholder="0.00"
                      required
                    />
                  </Field>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium">Líneas</h3>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setLines((current) => [...current, emptyLine()])
                    }
                  >
                    <PlusIcon data-icon="inline-start" />
                    Agregar línea
                  </Button>
                </div>

                <div className="overflow-x-auto rounded-xl border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 font-medium">Descripción</th>
                        <th className="px-3 py-2 font-medium">Insumo</th>
                        <th className="px-3 py-2 font-medium">Ticket</th>
                        <th className="px-3 py-2 font-medium">Conversión</th>
                        <th className="px-3 py-2 text-right font-medium">
                          Inventario
                        </th>
                        <th className="px-3 py-2 text-right font-medium">
                          Total
                        </th>
                        <th className="w-10 px-3 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {lines.map((line) => {
                        const selectedIngredient =
                          ingredientOptions.find(
                            (option) => option.value === line.ingredientId
                          ) ?? null

                        return (
                          <tr key={line.key} className="border-t align-top">
                            <td className="px-3 py-2">
                              <Input
                                value={line.rawDescription}
                                onChange={(event) =>
                                  updateLine(line.key, {
                                    rawDescription: event.target.value,
                                  })
                                }
                                placeholder="Como aparece en el ticket"
                                className="min-w-40"
                              />
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex min-w-44 flex-col gap-1">
                                <Combobox
                                  items={ingredientOptions}
                                  value={selectedIngredient}
                                  onValueChange={(next) =>
                                    selectIngredient(
                                      line.key,
                                      next?.value ?? ""
                                    )
                                  }
                                  isItemEqualToValue={(option, current) =>
                                    option.value === current.value
                                  }
                                >
                                  <ComboboxInput
                                    placeholder="Buscar insumo…"
                                    showClear={Boolean(line.ingredientId)}
                                    className="w-full"
                                  />
                                  <ComboboxContent>
                                    <ComboboxEmpty>Sin insumos</ComboboxEmpty>
                                    <ComboboxList>
                                      {(option: {
                                        value: string
                                        label: string
                                      }) => (
                                        <ComboboxItem
                                          key={option.value}
                                          value={option}
                                        >
                                          {option.label}
                                        </ComboboxItem>
                                      )}
                                    </ComboboxList>
                                  </ComboboxContent>
                                </Combobox>
                                <button
                                  type="button"
                                  className="self-start text-[11px] text-muted-foreground underline underline-offset-4"
                                  onClick={() =>
                                    setIngredientTarget(line.key)
                                  }
                                >
                                  Crear insumo
                                </button>
                              </div>
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-1">
                                <Input
                                  type="number"
                                  inputMode="decimal"
                                  min="0"
                                  step="0.0001"
                                  value={line.sourceQuantity}
                                  onChange={(event) =>
                                    updateLine(line.key, {
                                      sourceQuantity: event.target.value,
                                    })
                                  }
                                  className="w-20 text-right tabular-nums"
                                />
                                <select
                                  value={line.sourceUnit}
                                  onChange={(event) =>
                                    updateLine(line.key, {
                                      sourceUnit: event.target
                                        .value as UnitCode,
                                    })
                                  }
                                  className="h-8 rounded-md border border-input bg-background px-1.5 text-sm"
                                >
                                  {UNIT_CODES.map((unit) => (
                                    <option key={unit} value={unit}>
                                      {unitLabel(unit)}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                <span>1 {unitLabel(line.sourceUnit)} =</span>
                                <Input
                                  type="number"
                                  inputMode="decimal"
                                  min="0"
                                  step="0.0001"
                                  value={line.aliasQuantity}
                                  onChange={(event) =>
                                    updateLine(line.key, {
                                      aliasQuantity: event.target.value,
                                    })
                                  }
                                  className="w-20 text-right tabular-nums"
                                />
                                <select
                                  value={line.aliasUnit}
                                  onChange={(event) =>
                                    updateLine(line.key, {
                                      aliasUnit: event.target
                                        .value as UnitCode,
                                    })
                                  }
                                  className="h-8 rounded-md border border-input bg-background px-1.5 text-sm"
                                >
                                  {UNIT_CODES.map((unit) => (
                                    <option key={unit} value={unit}>
                                      {unitLabel(unit)}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {precise.format(inventoryQuantity(line))}{" "}
                              {unitLabel(line.aliasUnit)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <Input
                                type="number"
                                inputMode="decimal"
                                min="0"
                                step="0.01"
                                value={line.lineTotalGross}
                                onChange={(event) =>
                                  updateLine(line.key, {
                                    lineTotalGross: event.target.value,
                                  })
                                }
                                className="w-28 text-right tabular-nums"
                              />
                            </td>
                            <td className="px-3 py-2">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={() =>
                                  setLines((current) =>
                                    current.filter(
                                      (item) => item.key !== line.key
                                    )
                                  )
                                }
                                aria-label="Quitar línea"
                                disabled={lines.length === 1}
                              >
                                <Trash2Icon />
                              </Button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-4 text-sm">
                  <span className="text-muted-foreground">
                    Suma de líneas:{" "}
                    <span className="font-medium text-foreground tabular-nums">
                      ${money.format(linesTotal)}
                    </span>
                  </span>
                  <span className="text-muted-foreground">
                    Total capturado:{" "}
                    <span className="font-medium text-foreground tabular-nums">
                      ${money.format(Number(total) || 0)}
                    </span>
                  </span>
                </div>
              </div>

              <Field>
                <FieldLabel htmlFor="purchase-notes">Notas</FieldLabel>
                <Textarea
                  id="purchase-notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  rows={2}
                  maxLength={500}
                  placeholder="Opcional"
                />
              </Field>
            </div>
          </div>

          <DialogFooter className="mx-0 mb-0 shrink-0 rounded-none">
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
              Guardar compra
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>

      {supplierDialogOpen ? (
        <QuickSupplierDialog
          open
          onOpenChange={setSupplierDialogOpen}
          defaultName=""
          onCreated={handleSupplierCreated}
        />
      ) : null}

      {ingredientTargetLine ? (
        <QuickIngredientDialog
          key={ingredientTargetLine.key}
          open
          onOpenChange={(next) => {
            if (!next) setIngredientTarget(null)
          }}
          defaultName={ingredientTargetLine.rawDescription}
          defaultUnit={ingredientTargetLine.sourceUnit}
          defaultCost={
            Number(ingredientTargetLine.sourceQuantity) > 0
              ? Number(ingredientTargetLine.lineTotalGross) /
                Number(ingredientTargetLine.sourceQuantity)
              : undefined
          }
          onCreated={handleIngredientCreated}
        />
      ) : null}
    </Dialog>
  )
}
