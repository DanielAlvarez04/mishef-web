"use client"

import { useEffect, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  CheckIcon,
  Loader2Icon,
  PlusIcon,
  RefreshCwIcon,
  Trash2Icon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"

import {
  approvePurchase,
  extractTicket,
  rejectPurchase,
  type PurchaseItemInput,
  type ReviewInput,
} from "@/app/(app)/purchases/actions"
import { updateSupplier } from "@/app/(app)/suppliers/actions"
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
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  UNIT_CODES,
  convertUnitValue,
  unitLabel,
  type UnitCode,
} from "@/lib/catalog"
import { sameNumber, sameText } from "@/lib/diff"
import {
  duplicatePurchaseId,
  purchaseStatusLabel,
  purchaseStatusVariant,
  type PurchaseDetail,
  type PurchaseIngredient,
  type PurchaseItem,
  type Supplier,
} from "@/lib/purchases"
import { QuickIngredientDialog } from "./quick-ingredient-dialog"
import { QuickSupplierDialog } from "./quick-supplier-dialog"

interface DraftItem {
  key: string
  rawDescription: string
  ingredientId: string
  sourceQuantity: string
  sourceUnit: UnitCode
  aliasQuantity: string
  aliasUnit: UnitCode
  lineTotalGross: string
  confidence?: number
  mappingSource?: string
}

const money = new Intl.NumberFormat("es-MX", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const precise = new Intl.NumberFormat("es-MX", {
  maximumFractionDigits: 6,
})

function toDraft(items: PurchaseItem[]): DraftItem[] {
  return items.map((item) => ({
    key: item.id,
    rawDescription: item.rawDescription,
    ingredientId: item.ingredientId ?? "",
    sourceQuantity: item.sourceQuantity ?? item.quantity,
    sourceUnit: item.sourceUnit ?? item.unit,
    aliasQuantity: item.aliasQuantity ?? "1",
    aliasUnit: item.aliasUnit ?? item.unit,
    lineTotalGross: item.lineTotalGross,
    confidence:
      item.confidence === null ? undefined : Number(item.confidence),
    mappingSource: item.mappingSource ?? undefined,
  }))
}

function inventoryQuantityOf(item: DraftItem): number {
  const source = Number(item.sourceQuantity)
  const factor = Number(item.aliasQuantity)

  if (!Number.isFinite(source) || source <= 0) return 0
  if (!Number.isFinite(factor) || factor <= 0) return 0

  return source * factor
}

function unitCostOf(item: DraftItem): number {
  const quantity = inventoryQuantityOf(item)
  const total = Number(item.lineTotalGross)

  if (!Number.isFinite(quantity) || quantity <= 0) return 0
  if (!Number.isFinite(total) || total < 0) return 0

  return total / quantity
}

/** Factor sugerido al cambiar de unidad del ticket a la del insumo. */
function defaultAliasFactor(from: UnitCode, to: UnitCode): string {
  const converted = convertUnitValue(1, from, to)
  return converted === null ? "1" : String(converted)
}

function normalizeSupplierName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
}

function normalizeItems(items: DraftItem[]): string {
  return JSON.stringify(
    items.map((item) => ({
      rawDescription: item.rawDescription.trim(),
      ingredientId: item.ingredientId,
      sourceQuantity: Number(item.sourceQuantity) || 0,
      sourceUnit: item.sourceUnit,
      aliasQuantity: Number(item.aliasQuantity) || 0,
      aliasUnit: item.aliasUnit,
      lineTotalGross: Number(item.lineTotalGross) || 0,
    }))
  )
}

export function PurchaseReview({
  purchase,
  suppliers,
  ingredients,
  canManage,
  onDone,
  onRefresh,
  onDirtyChange,
}: {
  purchase: PurchaseDetail
  suppliers: Supplier[]
  ingredients: PurchaseIngredient[]
  canManage: boolean
  onDone?: () => void
  onRefresh?: () => void
  onDirtyChange?: (dirty: boolean) => void
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  const [availableSuppliers, setAvailableSuppliers] = useState(suppliers)
  const [availableIngredients, setAvailableIngredients] = useState(ingredients)
  const [supplierDialogOpen, setSupplierDialogOpen] = useState(false)
  const [ingredientTarget, setIngredientTarget] = useState<string | null>(null)

  const [supplierId, setSupplierId] = useState(purchase.supplierId ?? "")
  const [folio, setFolio] = useState(purchase.folio ?? "")
  const [purchasedAt, setPurchasedAt] = useState(
    purchase.purchasedAt.slice(0, 10)
  )
  const [total, setTotal] = useState(purchase.total)
  const [notes, setNotes] = useState(purchase.notes ?? "")
  const [items, setItems] = useState<DraftItem[]>(() =>
    toDraft(purchase.items)
  )

  const [confirmApprove, setConfirmApprove] = useState(false)
  const [confirmReject, setConfirmReject] = useState(false)
  const [rejectReason, setRejectReason] = useState("")

  const closed =
    purchase.status === "APPROVED" || purchase.status === "REJECTED"
  const editable = canManage && !closed
  const duplicateId = duplicatePurchaseId(purchase)
  const extractedJson = purchase.extractedJson
  const extractedMeta =
    extractedJson && typeof extractedJson === "object" && !Array.isArray(extractedJson)
      ? (extractedJson as Record<string, unknown>)
      : null
  const detectedSupplier =
    typeof extractedMeta?.supplierName === "string"
      ? extractedMeta.supplierName.trim()
      : ""
  const dateDetected =
    typeof extractedMeta?.purchasedAt === "string" &&
    extractedMeta.purchasedAt.trim().length > 0

  const supplierOptions = availableSuppliers.map((supplier) => ({
    value: supplier.id,
    label: supplier.name,
  }))
  const selectedSupplier =
    supplierOptions.find((option) => option.value === supplierId) ?? null
  const selectedSupplierData =
    availableSuppliers.find((supplier) => supplier.id === supplierId) ?? null
  const normalizedDetected = detectedSupplier
    ? normalizeSupplierName(detectedSupplier)
    : ""
  const selectedSupplierHasDetected =
    selectedSupplierData && normalizedDetected
      ? normalizeSupplierName(selectedSupplierData.name) ===
          normalizedDetected ||
        selectedSupplierData.aliases.some(
          (alias) => normalizeSupplierName(alias) === normalizedDetected
        )
      : false
  const ingredientOptions = availableIngredients.map((ingredient) => ({
    value: ingredient.id,
    label: ingredient.name,
  }))
  const ingredientTargetItem =
    items.find((item) => item.key === ingredientTarget) ?? null
  const detectedSupplierExists = normalizedDetected
    ? availableSuppliers.some(
        (supplier) =>
          normalizeSupplierName(supplier.name) === normalizedDetected ||
          supplier.aliases.some(
            (alias) => normalizeSupplierName(alias) === normalizedDetected
          )
      )
    : false

  const linesTotal = items.reduce(
    (sum, item) => sum + (Number(item.lineTotalGross) || 0),
    0
  )
  const ticketTotal = Number(total) || 0
  const difference = linesTotal - ticketTotal
  const mismatch = Math.abs(difference) > 0.5
  const unmapped = items.filter(
    (item) => Number(item.lineTotalGross) > 0 && !item.ingredientId
  ).length
  const dirty =
    supplierId !== (purchase.supplierId ?? "") ||
    !sameText(folio, purchase.folio) ||
    purchasedAt !== purchase.purchasedAt.slice(0, 10) ||
    !sameNumber(total, purchase.total) ||
    !sameText(notes, purchase.notes) ||
    normalizeItems(items) !== normalizeItems(toDraft(purchase.items))

  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  function updateItem(key: string, patch: Partial<DraftItem>) {
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, ...patch } : item))
    )
  }

  function selectIngredient(key: string, ingredientId: string) {
    const item = items.find((current) => current.key === key)
    const ingredient = availableIngredients.find(
      (current) => current.id === ingredientId
    )

    updateItem(key, {
      ingredientId,
      ...(item && ingredient
        ? {
            aliasUnit: ingredient.displayUnit,
            aliasQuantity: defaultAliasFactor(
              item.sourceUnit,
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

  function addDetectedAlias() {
    if (!selectedSupplierData || !detectedSupplier) return

    startTransition(async () => {
      const result = await updateSupplier(selectedSupplierData.id, {
        aliases: [
          ...new Set([...selectedSupplierData.aliases, detectedSupplier]),
        ],
      })

      if (!result.ok || !result.data) {
        toast.error(result.message ?? "No se pudo guardar el alias")
        return
      }

      setAvailableSuppliers((current) =>
        current.map((supplier) =>
          supplier.id === selectedSupplierData.id ? result.data! : supplier
        )
      )
      toast.success("Alias del proveedor guardado")
    })
  }

  function handleIngredientCreated(ingredient: PurchaseIngredient) {
    setAvailableIngredients((current) => [...current, ingredient])

    if (!ingredientTarget) return

    const item = items.find((current) => current.key === ingredientTarget)

    updateItem(ingredientTarget, {
      ingredientId: ingredient.id,
      aliasUnit: ingredient.displayUnit,
      aliasQuantity: item
        ? defaultAliasFactor(item.sourceUnit, ingredient.displayUnit)
        : "1",
    })
    setIngredientTarget(null)
  }

  function addLine() {
    setItems((current) => [
      ...current,
      {
        key: `new-${Date.now()}-${current.length}`,
        rawDescription: "",
        ingredientId: "",
        sourceQuantity: "1",
        sourceUnit: "UNIT",
        aliasQuantity: "1",
        aliasUnit: "UNIT",
        lineTotalGross: "0",
        mappingSource: "MANUAL",
      },
    ])
  }

  function removeLine(key: string) {
    setItems((current) => current.filter((item) => item.key !== key))
  }

  function buildPatch(): ReviewInput | null {
    const patch: ReviewInput = {}

    if (supplierId !== (purchase.supplierId ?? "")) {
      patch.supplierId = supplierId || null
    }

    if (!sameText(folio, purchase.folio)) {
      patch.folio = folio.trim() || null
    }

    if (purchasedAt !== purchase.purchasedAt.slice(0, 10)) {
      patch.purchasedAt = `${purchasedAt}T12:00:00.000Z`
    }

    if (!sameNumber(total, purchase.total)) {
      patch.total = ticketTotal
    }

    if (!sameText(notes, purchase.notes)) {
      patch.notes = notes.trim() || null
    }

    if (normalizeItems(items) !== normalizeItems(toDraft(purchase.items))) {
      const draftItems = items.filter(
        (item) => item.rawDescription.trim().length > 0
      )

      for (const item of draftItems) {
        if (
          Number(item.lineTotalGross) > 0 &&
          !item.ingredientId
        ) {
          toast.error(`Asigna un insumo a "${item.rawDescription}".`)
          return null
        }

        if (
          Number(item.sourceQuantity) <= 0 ||
          Number(item.aliasQuantity) <= 0 ||
          inventoryQuantityOf(item) <= 0
        ) {
          toast.error(
            `Revisa la cantidad de "${item.rawDescription}". Debe ser mayor a cero.`
          )
          return null
        }
      }

      patch.items = draftItems.map<PurchaseItemInput>((item) => ({
        rawDescription: item.rawDescription.trim(),
        ingredientId: item.ingredientId || null,
        quantity: Number(inventoryQuantityOf(item).toFixed(4)),
        unit: item.aliasUnit,
        sourceQuantity: Number(item.sourceQuantity),
        sourceUnit: item.sourceUnit,
        aliasQuantity: Number(item.aliasQuantity),
        aliasUnit: item.aliasUnit,
        unitCostGross: Number(unitCostOf(item).toFixed(6)),
        lineTotalGross: Number(item.lineTotalGross) || 0,
        confidence: item.confidence,
        mappingSource: item.mappingSource ?? "MANUAL",
      }))
    }

    return patch
  }

  function reExtract() {
    startTransition(async () => {
      const result = await extractTicket(purchase.id)

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo leer el ticket")
        return
      }

      toast.success("Ticket leído de nuevo")
      if (onRefresh) onRefresh()
      else router.refresh()
    })
  }

  function approve() {
    if (mismatch) {
      toast.error(
        `La suma de las líneas ($${money.format(linesTotal)}) no coincide con el total del ticket ($${money.format(ticketTotal)}).`
      )
      return
    }

    if (unmapped > 0) {
      toast.error(
        unmapped === 1
          ? "Falta mapear el ingrediente de una línea"
          : `Faltan ${unmapped} líneas por mapear a un ingrediente`
      )
      return
    }

    const patch = buildPatch()

    if (!patch) return

    startTransition(async () => {
      const result = await approvePurchase(purchase.id, patch)

      if (!result.ok) {
        toast.error(result.message ?? "No pudimos aprobar el ticket")
        return
      }

      toast.success("Compra aprobada: el inventario ya tiene las entradas")
      setConfirmApprove(false)
      if (onDone) onDone()
      else router.refresh()
    })
  }

  function reject() {
    startTransition(async () => {
      const result = await rejectPurchase(
        purchase.id,
        rejectReason.trim() || undefined
      )

      if (!result.ok) {
        toast.error(result.message ?? "No pudimos rechazar el ticket")
        return
      }

      toast.success("Ticket rechazado")
      setConfirmReject(false)
      if (onDone) onDone()
      else router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">
              Ticket de compra
            </h1>
            <Badge variant={purchaseStatusVariant(purchase.status)}>
              {purchaseStatusLabel(purchase.status)}
            </Badge>
            {purchase.confidence !== null ? (
              <span className="text-xs text-muted-foreground">
                Confianza IA {Math.round(Number(purchase.confidence) * 100)}%
              </span>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            {purchase.branch?.name ?? "Toda la organización"} · Registrado el{" "}
            {new Date(purchase.createdAt).toLocaleDateString("es-MX", {
              timeZone: "America/Mexico_City",
            })}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {purchase.documentUrl ? (
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={
                <a
                  href={purchase.documentUrl}
                  target="_blank"
                  rel="noreferrer"
                />
              }
            >
              Ver foto original
            </Button>
          ) : null}
          {editable ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={reExtract}
            >
              <RefreshCwIcon data-icon="inline-start" />
              Volver a leer con IA
            </Button>
          ) : null}
        </div>
      </div>

      {duplicateId ? (
        <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div>
            <p className="font-medium text-destructive">
              Este ticket parece duplicado
            </p>
            <p className="text-muted-foreground">
              Ya existe otra compra con el mismo proveedor y folio.{" "}
              <Link
                href={`/finance?tab=gastos&purchase=${duplicateId}`}
                className="underline underline-offset-4"
              >
                Ver la otra compra
              </Link>
              . Corrige el folio o rechaza este ticket.
            </p>
          </div>
        </div>
      ) : null}

      {purchase.status === "FAILED" ? (
        <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div>
            <p className="font-medium text-destructive">
              La IA no pudo leer el ticket
            </p>
            <p className="text-muted-foreground">
              Captura el proveedor, la fecha, el total y las líneas a mano, o
              vuelve a intentar la extracción con una foto más clara.
            </p>
          </div>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Datos del ticket</CardTitle>
          <CardDescription>
            Estos datos se guardan tal como aparecen en el ticket.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field>
            <FieldLabel htmlFor="purchase-supplier">Proveedor</FieldLabel>
            <Combobox
              items={supplierOptions}
              value={selectedSupplier}
              onValueChange={(next) => setSupplierId(next?.value ?? "")}
              isItemEqualToValue={(item, current) =>
                item.value === current.value
              }
              disabled={!editable}
            >
              <ComboboxInput
                id="purchase-supplier"
                placeholder="Buscar proveedor…"
                showClear={Boolean(supplierId)}
                disabled={!editable}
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
            {editable ? (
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
            ) : null}
            {!supplierId ? (
              <p className="text-xs text-muted-foreground">
                Sin proveedor no se guardará el alias del ticket.
              </p>
            ) : null}
            {detectedSupplier && !detectedSupplierExists && !supplierId ? (
              <p className="text-xs text-muted-foreground">
                La IA detectó{" "}
                <span className="font-medium text-foreground">
                  {detectedSupplier}
                </span>
                .{" "}
                <button
                  type="button"
                  className="underline underline-offset-4"
                  onClick={() => setSupplierDialogOpen(true)}
                >
                  Crear proveedor
                </button>
              </p>
            ) : null}
            {detectedSupplier &&
            selectedSupplierData &&
            !selectedSupplierHasDetected ? (
              <button
                type="button"
                className="self-start text-left text-xs text-muted-foreground underline underline-offset-4"
                onClick={addDetectedAlias}
              >
                Agregar «{detectedSupplier}» como alias de{" "}
                {selectedSupplierData.name}
              </button>
            ) : null}
          </Field>

          <Field>
            <FieldLabel htmlFor="purchase-folio">Folio</FieldLabel>
            <Input
              id="purchase-folio"
              value={folio}
              disabled={!editable}
              maxLength={80}
              onChange={(event) => setFolio(event.target.value)}
              placeholder="Folio del ticket"
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="purchase-date">Fecha</FieldLabel>
            <Input
              id="purchase-date"
              type="date"
              value={purchasedAt}
              disabled={!editable}
              onChange={(event) => setPurchasedAt(event.target.value)}
            />
            {!dateDetected ? (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                La IA no detectó una fecha impresa; se usó la fecha de captura.
              </p>
            ) : null}
          </Field>

          <Field>
            <FieldLabel htmlFor="purchase-total">Total con IVA</FieldLabel>
            <Input
              id="purchase-total"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={total}
              disabled={!editable}
              onChange={(event) => setTotal(event.target.value)}
            />
          </Field>

          <Field className="sm:col-span-2 xl:col-span-4">
            <FieldLabel htmlFor="purchase-notes">Notas</FieldLabel>
            <Textarea
              id="purchase-notes"
              value={notes}
              disabled={!editable}
              maxLength={500}
              rows={2}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Observaciones de la revisión"
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-col gap-1">
            <CardTitle>Líneas del ticket</CardTitle>
            <CardDescription>
              Mapea cada línea a un insumo. El costo unitario se calcula con el
              total de la línea y la cantidad capturada.
            </CardDescription>
          </div>
          {editable ? (
            <Button variant="outline" size="sm" onClick={addLine}>
              <PlusIcon data-icon="inline-start" />
              Agregar línea
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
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
                    Costo unitario
                  </th>
                  <th className="px-3 py-2 text-right font-medium">Total</th>
                  {editable ? <th className="w-10 px-3 py-2" /> : null}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const selectedIngredient =
                    ingredientOptions.find(
                      (option) => option.value === item.ingredientId
                    ) ?? null

                  return (
                    <tr key={item.key} className="border-t align-top">
                      <td className="px-3 py-2">
                        {editable ? (
                          <Input
                            value={item.rawDescription}
                            maxLength={300}
                            onChange={(event) =>
                              updateItem(item.key, {
                                rawDescription: event.target.value,
                              })
                            }
                            placeholder="Como aparece en el ticket"
                            className="min-w-48"
                          />
                        ) : (
                          <span className="font-medium">
                            {item.rawDescription}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {editable ? (
                          <div className="flex min-w-48 flex-col gap-1">
                            <Combobox
                              items={ingredientOptions}
                              value={selectedIngredient}
                              onValueChange={(next) =>
                                selectIngredient(item.key, next?.value ?? "")
                              }
                              isItemEqualToValue={(option, current) =>
                                option.value === current.value
                              }
                            >
                              <ComboboxInput
                                placeholder="Buscar insumo…"
                                showClear={Boolean(item.ingredientId)}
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
                              className="self-start text-[11px] underline underline-offset-4 text-muted-foreground"
                              onClick={() => setIngredientTarget(item.key)}
                            >
                              Crear insumo
                            </button>
                          </div>
                        ) : (
                          <span>
                            {ingredientOptions.find(
                              (option) => option.value === item.ingredientId
                            )?.label ?? "Sin mapear"}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1">
                          {editable ? (
                            <>
                              <Input
                                type="number"
                                inputMode="decimal"
                                min="0"
                                step="0.0001"
                                value={item.sourceQuantity}
                                onChange={(event) =>
                                  updateItem(item.key, {
                                    sourceQuantity: event.target.value,
                                  })
                                }
                                className="w-20 text-right tabular-nums"
                              />
                              <select
                                value={item.sourceUnit}
                                onChange={(event) =>
                                  updateItem(item.key, {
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
                            </>
                          ) : (
                            <span className="tabular-nums">
                              {precise.format(Number(item.sourceQuantity))}{" "}
                              {unitLabel(item.sourceUnit)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          <span>1 {unitLabel(item.sourceUnit)} =</span>
                          {editable ? (
                            <>
                              <Input
                                type="number"
                                inputMode="decimal"
                                min="0"
                                step="0.0001"
                                value={item.aliasQuantity}
                                onChange={(event) =>
                                  updateItem(item.key, {
                                    aliasQuantity: event.target.value,
                                  })
                                }
                                className="w-20 text-right tabular-nums"
                              />
                              <select
                                value={item.aliasUnit}
                                onChange={(event) =>
                                  updateItem(item.key, {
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
                            </>
                          ) : (
                            <span>
                              {precise.format(Number(item.aliasQuantity))}{" "}
                              {unitLabel(item.aliasUnit)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {precise.format(inventoryQuantityOf(item))}{" "}
                        {unitLabel(item.aliasUnit)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                        ${precise.format(unitCostOf(item))} /{" "}
                        {unitLabel(item.aliasUnit)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {editable ? (
                          <Input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.01"
                            value={item.lineTotalGross}
                            onChange={(event) =>
                              updateItem(item.key, {
                                lineTotalGross: event.target.value,
                              })
                            }
                            className="w-28 text-right tabular-nums"
                          />
                        ) : (
                          <span className="tabular-nums">
                            ${money.format(Number(item.lineTotalGross))}
                          </span>
                        )}
                      </td>
                      {editable ? (
                        <td className="px-3 py-2">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => removeLine(item.key)}
                            aria-label="Quitar línea"
                          >
                            <Trash2Icon />
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  )
                })}
                {items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={editable ? 8 : 7}
                      className="px-3 py-8 text-center text-sm text-muted-foreground"
                    >
                      {purchase.status === "PROCESSING"
                        ? "El ticket aún se está leyendo. Vuelve a intentar la extracción."
                        : "Sin líneas. Agrega las que aparecen en el ticket."}
                    </td>
                  </tr>
                ) : null}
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
              Total del ticket:{" "}
              <span className="font-medium text-foreground tabular-nums">
                ${money.format(ticketTotal)}
              </span>
            </span>
            <span
              className={
                mismatch
                  ? "font-medium text-destructive tabular-nums"
                  : "font-medium text-emerald-600 tabular-nums dark:text-emerald-400"
              }
            >
              {mismatch
                ? `Diferencia ${difference > 0 ? "+" : ""}$${money.format(difference)}`
                : "Cuadra"}
            </span>
          </div>
        </CardContent>
      </Card>

      {editable ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => setConfirmReject(true)}
            disabled={pending}
          >
            <XIcon data-icon="inline-start" />
            Rechazar
          </Button>
          <Button
            onClick={() => setConfirmApprove(true)}
            disabled={pending || items.length === 0}
          >
            {pending ? (
              <Loader2Icon data-icon="inline-start" className="animate-spin" />
            ) : (
              <CheckIcon data-icon="inline-start" />
            )}
            {pending ? "Guardando y aprobando…" : "Aprobar y entrar al inventario"}
          </Button>
        </div>
      ) : null}

      <AlertDialog open={confirmApprove} onOpenChange={setConfirmApprove}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-emerald-500/10 text-emerald-600 dark:bg-emerald-400/20 dark:text-emerald-400">
              <CheckIcon />
            </AlertDialogMedia>
            <AlertDialogTitle>¿Aprobar esta compra?</AlertDialogTitle>
            <AlertDialogDescription>
              Se guardará el mapeo actual y se crearán {items.length}{" "}
              movimiento(s) de inventario por ${money.format(linesTotal)}. El
              costo de cada insumo se actualizará al de este ticket. No se puede
              deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={approve} disabled={pending}>
              Aprobar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmReject} onOpenChange={setConfirmReject}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20">
              <XIcon />
            </AlertDialogMedia>
            <AlertDialogTitle>¿Rechazar este ticket?</AlertDialogTitle>
            <AlertDialogDescription>
              No se tocará el inventario. Puedes dejar un motivo para el
              registro.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(event) => setRejectReason(event.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Motivo (opcional)"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={reject}
              disabled={pending}
            >
              Rechazar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {supplierDialogOpen ? (
        <QuickSupplierDialog
          key={detectedSupplier || "manual"}
          open
          onOpenChange={setSupplierDialogOpen}
          defaultName={detectedSupplier}
          detectedName={detectedSupplier || undefined}
          onCreated={handleSupplierCreated}
        />
      ) : null}

      {ingredientTargetItem ? (
        <QuickIngredientDialog
          key={ingredientTargetItem.key}
          open
          onOpenChange={(open) => {
            if (!open) setIngredientTarget(null)
          }}
          defaultName={ingredientTargetItem.rawDescription}
          defaultUnit={ingredientTargetItem.sourceUnit}
          defaultCost={
            Number(ingredientTargetItem.sourceQuantity) > 0
              ? Number(ingredientTargetItem.lineTotalGross) /
                Number(ingredientTargetItem.sourceQuantity)
              : undefined
          }
          onCreated={handleIngredientCreated}
        />
      ) : null}
    </div>
  )
}
