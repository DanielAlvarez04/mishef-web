"use client"

import { Fragment, useEffect, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { createWaste, presignWastePhoto } from "@/app/(app)/waste/actions"
import { ImageDropzone } from "@/components/catalog/image-dropzone"
import { IngredientCombobox } from "@/components/catalog/recipe-rows"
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
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxSeparator,
} from "@/components/ui/combobox"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { unitLabel, type Ingredient } from "@/lib/catalog"
import { primaryChipClass } from "@/lib/chips"
import {
  WASTE_REASONS,
  type WasteProduct,
  type WasteReasonCode,
} from "@/lib/waste"
import { cn } from "cn"

interface ProductOption {
  value: string
  label: string
}

interface ProductGroup {
  value: string
  items: ProductOption[]
}

function groupProducts(products: WasteProduct[]): ProductGroup[] {
  const groups = new Map<string, ProductOption[]>()

  for (const product of products) {
    const category = product.category?.name.trim() || "Sin categoría"
    const items = groups.get(category) ?? []
    items.push({ value: product.id, label: product.name })
    groups.set(category, items)
  }

  return [...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right, "es"))
    .map(([category, items]) => ({
      value: category,
      items: items.sort((left, right) =>
        left.label.localeCompare(right.label, "es")
      ),
    }))
}

function ProductCombobox({
  value,
  products,
  onChange,
  disabled,
}: {
  value: string
  products: WasteProduct[]
  onChange: (productId: string) => void
  disabled: boolean
}) {
  const groups = groupProducts(products)
  const selected =
    groups
      .flatMap((group) => group.items)
      .find((item) => item.value === value) ?? null

  return (
    <Combobox
      items={groups}
      value={selected}
      onValueChange={(next) => onChange(next?.value ?? "")}
      isItemEqualToValue={(item, current) => item.value === current.value}
      disabled={disabled}
    >
      <ComboboxInput
        aria-label="Producto"
        placeholder="Buscar producto…"
        disabled={disabled}
        showClear={Boolean(value)}
        className="w-full"
      />
      <ComboboxContent>
        <ComboboxEmpty>Sin productos</ComboboxEmpty>
        <ComboboxList>
          {(group: ProductGroup, index: number) => (
            <Fragment key={group.value}>
              {index > 0 ? <ComboboxSeparator /> : null}
              <ComboboxGroup items={group.items}>
                <ComboboxLabel>{group.value}</ComboboxLabel>
                <ComboboxCollection>
                  {(item: ProductOption) => (
                    <ComboboxItem key={item.value} value={item}>
                      {item.label}
                    </ComboboxItem>
                  )}
                </ComboboxCollection>
              </ComboboxGroup>
            </Fragment>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}

type WasteMode = "product" | "ingredient"

export function WasteForm({
  ingredients,
  products,
}: {
  ingredients: Ingredient[]
  products: WasteProduct[]
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  const [mode, setMode] = useState<WasteMode>(
    products.length > 0 ? "product" : "ingredient"
  )
  const [productId, setProductId] = useState("")
  const [ingredientId, setIngredientId] = useState("")
  const [quantity, setQuantity] = useState("")
  const [reason, setReason] = useState<WasteReasonCode>("EXPIRED")
  const [note, setNote] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const previewRef = useRef<string | null>(null)

  const ingredient = ingredients.find((item) => item.id === ingredientId)
  const unit = ingredient ? unitLabel(ingredient.displayUnit) : ""
  const selectedId = mode === "product" ? productId : ingredientId

  useEffect(() => {
    previewRef.current = previewUrl
  }, [previewUrl])

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    }
  }, [])

  function selectPhoto(nextFile: File) {
    if (previewUrl) URL.revokeObjectURL(previewUrl)

    setFile(nextFile)
    setPreviewUrl(URL.createObjectURL(nextFile))
  }

  function removePhoto() {
    if (previewUrl) URL.revokeObjectURL(previewUrl)

    setFile(null)
    setPreviewUrl(null)
  }

  function changeMode(next: WasteMode) {
    if (next === mode) return

    setMode(next)
    setQuantity("")
    setNote("")
    removePhoto()
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!selectedId) {
      toast.error(
        mode === "product"
          ? "Selecciona un producto"
          : "Selecciona un insumo"
      )
      return
    }

    const value = Number(quantity)
    if (!Number.isFinite(value) || value <= 0) {
      toast.error("Escribe una cantidad mayor que cero")
      return
    }

    startTransition(async () => {
      let photoKey: string | undefined

      // Si hay foto: se firma, se sube directo a R2 y se guarda solo la clave.
      if (file) {
        const presign = await presignWastePhoto(
          file.type || "image/jpeg",
          file.size
        )

        if (!presign.ok || !presign.data) {
          toast.error(presign.message ?? "No pudimos preparar la foto")
          return
        }

        const upload = await fetch(presign.data.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type || "image/jpeg" },
          body: file,
        }).catch(() => null)

        if (!upload?.ok) {
          toast.error("No pudimos subir la foto")
          return
        }

        photoKey = presign.data.key
      }

      const result = await createWaste({
        ...(mode === "product"
          ? { itemId: productId }
          : { ingredientId }),
        quantity,
        reason,
        note: note.trim() || undefined,
        photoKey,
      })

      if (!result.ok) {
        toast.error(result.message ?? "No pudimos registrar la merma")
        return
      }

      toast.success(
        `Merma registrada: $${Number(result.data?.cost ?? 0).toFixed(2)}`
      )
      setQuantity("")
      setNote("")
      removePhoto()
      router.refresh()
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Registrar merma</CardTitle>
        <CardDescription>
          El costo se calcula al momento de guardar con el costo del insumo o
          de la receta del producto.
        </CardDescription>
        <div className="flex flex-wrap items-center gap-1 pt-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-pressed={mode === "product"}
            disabled={pending || products.length === 0}
            className={cn(
              "h-7 gap-1.5 px-2.5 text-xs",
              primaryChipClass(mode === "product")
            )}
            onClick={() => changeMode("product")}
          >
            Producto
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-pressed={mode === "ingredient"}
            disabled={pending || ingredients.length === 0}
            className={cn(
              "h-7 gap-1.5 px-2.5 text-xs",
              primaryChipClass(mode === "ingredient")
            )}
            onClick={() => changeMode("ingredient")}
          >
            Insumo
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-3" onSubmit={submit}>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_11rem]">
            <Field>
              <FieldLabel>
                {mode === "product" ? "Producto" : "Insumo"}{" "}
                <span className="text-destructive">*</span>
              </FieldLabel>
              {mode === "product" ? (
                <ProductCombobox
                  value={productId}
                  products={products}
                  onChange={setProductId}
                  disabled={pending}
                />
              ) : (
                <IngredientCombobox
                  value={ingredientId}
                  ingredients={ingredients}
                  onChange={setIngredientId}
                  disabled={pending}
                  ariaLabel="Insumo"
                />
              )}
            </Field>

            <Field>
              <FieldLabel htmlFor="waste-quantity">
                Cantidad <span className="text-destructive">*</span>
              </FieldLabel>
              {mode === "ingredient" ? (
                <InputGroup>
                  <InputGroupInput
                    id="waste-quantity"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    placeholder="0"
                    required
                  />
                  {unit ? (
                    <InputGroupAddon align="inline-end">
                      <InputGroupText>{unit}</InputGroupText>
                    </InputGroupAddon>
                  ) : null}
                </InputGroup>
              ) : (
                <Input
                  id="waste-quantity"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="1"
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  placeholder="0"
                  required
                />
              )}
            </Field>

            <Field>
              <FieldLabel htmlFor="waste-reason">Motivo</FieldLabel>
              <Select
                value={reason}
                onValueChange={(value) =>
                  setReason((value as WasteReasonCode) ?? "OTHER")
                }
                items={WASTE_REASONS.map((item) => ({
                  value: item.value,
                  label: item.label,
                }))}
              >
                <SelectTrigger id="waste-reason" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WASTE_REASONS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <ImageDropzone
              url={previewUrl}
              onSelect={selectPhoto}
              onRemove={removePhoto}
              disabled={pending}
              title="Arrastra una foto o haz clic"
              description="JPG, PNG o WebP · máx. 5 MB"
              hint="Opcional. Evidencia de la merma."
              alt="Foto de la merma"
            />

            <Field>
              <FieldLabel htmlFor="waste-note">Nota (opcional)</FieldLabel>
              <Textarea
                id="waste-note"
                value={note}
                maxLength={280}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Se cayó la charola"
                className="min-h-40"
              />
            </Field>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              {mode === "ingredient"
                ? ingredient
                  ? `Unidad: ${unit}`
                  : "Selecciona un insumo"
                : "La cantidad se captura en unidades del producto."}
            </span>
            <Button type="submit" disabled={pending || !selectedId}>
              {pending ? "Guardando..." : "Guardar merma"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
