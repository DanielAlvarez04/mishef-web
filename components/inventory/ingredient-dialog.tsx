"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import { restrictToVerticalAxis } from "@dnd-kit/modifiers"
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import {
  GripVerticalIcon,
  ImageIcon,
  Loader2Icon,
  PlusIcon,
  SaveIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"

import {
  createRecipe,
  updateRecipe,
  type RecipeIngredientInput,
} from "@/app/(app)/catalog/actions"
import {
  createIngredient,
  getIngredientPos,
  getIngredientRecipe,
  saveIngredientPos,
  updateIngredient,
  type IngredientPosInput,
  type IngredientPresentationSummary,
  type IngredientUpdateInput,
} from "@/app/(app)/inventory/actions"
import { ImageDropzone } from "@/components/catalog/image-dropzone"
import { InfoHint } from "@/components/info-hint"
import {
  emptyRecipeRow,
  RecipeRows,
  recipeRowsFrom,
  type RecipeRow,
} from "@/components/catalog/recipe-rows"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ClearFieldsButton } from "@/components/ui/clear-fields-button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { EntityImage } from "@/components/ui/entity-image"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { UnitOptions } from "@/components/ui/unit-options"
import { useActionForm } from "@/hooks/use-action-form"
import {
  convertUnitValue,
  formatQuantity,
  UNIT_SELECT_ITEMS,
  unitLabel,
  unitsOfDimension,
  type Category,
  type Ingredient,
  type IngredientCategory,
  type IngredientLocation,
  type Recipe,
  type UnitCode,
} from "@/lib/catalog"
import { clearDraft, formValues, readDraft, writeDraft } from "@/lib/drafts"
import { isCoreProductName } from "@/lib/core-products"
import { primaryChipClass } from "@/lib/chips"
import { useCurrency } from "@/lib/currency"
import { isEmptyPatch, sameNumber, sameText } from "@/lib/diff"
import { getMediaGallery, removeMedia } from "@/lib/media-actions"
import {
  IMAGE_ACCEPT,
  uploadIngredientImage,
  uploadIngredientPresentationImage,
  validateImageFile,
} from "@/lib/uploads"
import { cn } from "cn"

interface PresentationDraft {
  key: string
  id?: string
  name: string
  isDefault: boolean
  isActive: boolean
  unitCost: string
  minStock: string
  maxStock: string
  locationId: string
  extraPrice: string
  /** Precio de esta presentación en el POS (vacío = hereda). */
  posPrice: string
  /** Imagen propia de la presentación. */
  imageUrl: string | null
  imageAssetId: string | null
  imageFile: File | null
  imagePreviewUrl: string | null
  imageRemoved: boolean
}

/** Firma de la receta para no guardar cuando no cambió nada. */
function recipeSignature(
  rows: RecipeRow[],
  yieldValue: string,
  notes: string,
  name: string
) {
  return JSON.stringify({
    name,
    rows: rows
      .filter((row) => row.ingredientId)
      .map((row) => [
        row.variantId ?? null,
        row.ingredientId,
        row.presentationId ?? null,
        Number(row.quantity.replace(",", ".")) || 0,
        row.unit,
        row.isOptional,
      ]),
    yield: Number(yieldValue.replace(",", ".")) || 0,
    notes: notes.trim(),
  })
}

/** Firma de los precios POS por presentación para detectar cambios. */
function posPresentationSignature(
  rows: Array<{ presentationId?: string; name: string; price: string | number }>
): string {
  return JSON.stringify(
    rows
      .map((row) => [
        row.presentationId ?? "",
        row.name.trim(),
        Number(String(row.price).replace(",", ".")) || 0,
      ])
      .sort((left, right) =>
        String(left[1]).localeCompare(String(right[1]), "es")
      )
  )
}

/** Rendimiento guardado, expresado en la unidad visible del insumo. */
function recipeYieldIn(recipe: Recipe, unit: UnitCode): string {
  if (!recipe.yieldQuantity || !recipe.yieldUnit) return "1"

  const converted = convertUnitValue(
    Number(recipe.yieldQuantity),
    recipe.yieldUnit,
    unit
  )

  return converted === null ? recipe.yieldQuantity : String(converted)
}

/** Miniatura para la imagen propia de una presentación del insumo. */
function PresentationImageButton({
  row,
  index,
  disabled,
  onSelect,
  onRemove,
}: {
  row: PresentationDraft
  index: number
  disabled: boolean
  onSelect: (file: File) => void
  onRemove: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const src = row.imagePreviewUrl ?? row.imageUrl
  const label = row.name.trim() || `Presentación ${index + 1}`

  function handleFile(file: File | null | undefined) {
    if (!file || disabled) return

    const problem = validateImageFile(file)

    if (problem) {
      toast.error(problem)
      return
    }

    onSelect(file)
  }

  return (
    <div className="relative size-8 shrink-0">
      <button
        type="button"
        disabled={disabled}
        aria-label={`${src ? "Reemplazar" : "Agregar"} imagen de ${label}`}
        title={`${src ? "Reemplazar" : "Agregar"} imagen de ${label}`}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "flex size-8 items-center justify-center overflow-hidden rounded-md border bg-muted transition-colors hover:border-primary/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
          disabled && "cursor-not-allowed opacity-60"
        )}
      >
        {src ? (
          <EntityImage
            src={src}
            alt=""
            sizes="32px"
            className="size-full object-cover"
          />
        ) : (
          <ImageIcon className="size-4 text-muted-foreground" />
        )}
      </button>

      {src ? (
        <button
          type="button"
          disabled={disabled}
          aria-label={`Quitar imagen de ${label}`}
          title={`Quitar imagen de ${label}`}
          onClick={onRemove}
          className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        >
          <XIcon className="size-2.5" />
        </button>
      ) : null}

      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        className="sr-only"
        disabled={disabled}
        onChange={(event) => {
          handleFile(event.target.files?.[0])
          event.target.value = ""
        }}
      />
    </div>
  )
}

function SortablePresentationCard({
  row,
  index,
  unitSymbol,
  savedStock,
  disabled,
  canRemove,
  locationItems,
  posEnabled,
  posCategoryItems,
  posCategoryId,
  currency,
  onUpdate,
  onRemove,
  onImageSelect,
  onImageRemove,
  onPosCategoryChange,
}: {
  row: PresentationDraft
  index: number
  unitSymbol: string
  savedStock: string
  disabled: boolean
  canRemove: boolean
  locationItems: Array<{ value: string; label: string }>
  posEnabled: boolean
  posCategoryItems: Array<{ value: string; label: string }>
  posCategoryId: string
  currency: string
  onUpdate: (changes: Partial<PresentationDraft>) => void
  onRemove: () => void
  onImageSelect: (file: File) => void
  onImageRemove: () => void
  onPosCategoryChange: (value: string) => void
}) {
  const [open, setOpen] = useState(index === 0)
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: row.key, disabled })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <Collapsible
      ref={setNodeRef}
      style={style}
      open={open}
      onOpenChange={setOpen}
      className={cn(
        "overflow-hidden rounded-lg border",
        isDragging && "relative z-10 opacity-70"
      )}
    >
      <div className="flex flex-wrap items-center gap-1.5 bg-muted/50 p-2">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={"Reordenar " + (row.name || "presentación")}
          className="shrink-0 cursor-grab touch-none text-muted-foreground active:cursor-grabbing"
          disabled={disabled}
          {...attributes}
          {...listeners}
        >
          <GripVerticalIcon />
        </Button>

        <RadioGroupItem
          value={row.key}
          aria-label={
            "Marcar " + (row.name || "presentación") + " como principal"
          }
          disabled={disabled}
        />

        <PresentationImageButton
          row={row}
          index={index}
          disabled={disabled}
          onSelect={onImageSelect}
          onRemove={onImageRemove}
        />

        <Input
          value={row.name}
          maxLength={120}
          placeholder={`Presentación ${index + 1}`}
          className="min-w-0 sm:w-64"
          disabled={disabled}
          onChange={(event) => onUpdate({ name: event.target.value })}
        />

        <CollapsibleTrigger
          type="button"
          className="min-w-6 flex-1 self-stretch"
          aria-label={
            (open ? "Contraer " : "Expandir ") +
            (row.name || "presentación")
          }
        />

        <Badge
          variant="secondary"
          className="h-8 shrink-0 px-2.5 text-sm tabular-nums"
        >
          {formatQuantity(savedStock)} {unitSymbol}
        </Badge>

        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={"Eliminar " + (row.name || "presentación")}
          className="shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
          disabled={disabled || !canRemove}
          title={
            canRemove
              ? "Eliminar presentación"
              : "El insumo debe conservar una presentación"
          }
          onClick={onRemove}
        >
          <Trash2Icon />
        </Button>
      </div>

      <CollapsibleContent>
        <div className="grid gap-3 border-t p-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field>
            <FieldLabel>Costo unitario</FieldLabel>
            <InputGroup>
              <InputGroupAddon align="inline-start">
                <InputGroupText>$</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                type="number"
                min="0"
                step="0.01"
                value={row.unitCost}
                placeholder="0"
                disabled={disabled}
                onChange={(event) =>
                  onUpdate({ unitCost: event.target.value })
                }
              />
              <InputGroupAddon align="inline-end">
                <InputGroupText>/{unitSymbol}</InputGroupText>
              </InputGroupAddon>
            </InputGroup>
          </Field>

          <Field>
            <FieldLabel>Extra de venta</FieldLabel>
            <InputGroup>
              <InputGroupAddon align="inline-start">
                <InputGroupText>$</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                type="number"
                min="0"
                step="0.01"
                value={row.extraPrice}
                placeholder="0"
                disabled={disabled}
                onChange={(event) =>
                  onUpdate({ extraPrice: event.target.value })
                }
              />
            </InputGroup>
          </Field>

          <Field>
            <FieldLabel>Stock mínimo</FieldLabel>
            <InputGroup>
              <InputGroupInput
                type="number"
                min="0"
                value={row.minStock}
                placeholder="0"
                disabled={disabled}
                onChange={(event) =>
                  onUpdate({ minStock: event.target.value })
                }
              />
              <InputGroupAddon align="inline-end">
                <InputGroupText>{unitSymbol}</InputGroupText>
              </InputGroupAddon>
            </InputGroup>
          </Field>

          <Field>
            <FieldLabel>Stock máximo</FieldLabel>
            <InputGroup>
              <InputGroupInput
                type="number"
                min="0"
                value={row.maxStock}
                placeholder="0"
                disabled={disabled}
                onChange={(event) =>
                  onUpdate({ maxStock: event.target.value })
                }
              />
              <InputGroupAddon align="inline-end">
                <InputGroupText>{unitSymbol}</InputGroupText>
              </InputGroupAddon>
            </InputGroup>
          </Field>

          <Field>
            <FieldLabel>Ubicación</FieldLabel>
            <Select
              value={row.locationId || "none"}
              onValueChange={(value) =>
                onUpdate({
                  locationId: value === "none" ? "" : (value ?? ""),
                })
              }
              items={[{ value: "none", label: "Default" }, ...locationItems]}
              disabled={disabled}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Default</SelectItem>
                {locationItems.map((location) => (
                  <SelectItem key={location.value} value={location.value}>
                    {location.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          {posEnabled ? (
            <>
              <Field>
                <FieldLabel>
                  Categoría POS <span className="text-destructive">*</span>
                </FieldLabel>
                <Select
                  value={posCategoryId}
                  onValueChange={(value) =>
                    onPosCategoryChange(value ?? "")
                  }
                  items={posCategoryItems}
                  disabled={disabled || posCategoryItems.length === 0}
                >
                  <SelectTrigger
                    className="w-full"
                    aria-label="Categoría del artículo en el POS"
                  >
                    <SelectValue placeholder="Seleccionar categoría" />
                  </SelectTrigger>
                  <SelectContent>
                    {posCategoryItems.map((category) => (
                      <SelectItem key={category.value} value={category.value}>
                        {category.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel>
                  Precio{" "}
                  {row.isDefault ? (
                    <span className="text-destructive">*</span>
                  ) : null}
                </FieldLabel>
                <InputGroup>
                  <InputGroupAddon align="inline-start">
                    <InputGroupText>{currency}</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupInput
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0"
                    value={row.posPrice}
                    disabled={disabled}
                    onChange={(event) =>
                      onUpdate({ posPrice: event.target.value })
                    }
                  />
                </InputGroup>
              </Field>
            </>
          ) : null}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}

export function IngredientDialog({
  open,
  onOpenChange,
  ingredient,
  categories = [],
  locations = [],
  ingredients = [],
  articleCategories = [],
  branchName = null,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  ingredient?: Ingredient | null
  categories: IngredientCategory[]
  locations: IngredientLocation[]
  /** Insumos disponibles para construir la receta de producción. */
  ingredients?: Ingredient[]
  /** Categorías de artículo para publicar el insumo en el POS. */
  articleCategories?: Category[]
  /** Sucursal donde se registra el stock inicial; `null` = organización. */
  branchName?: string | null
}) {
  const router = useRouter()
  const currency = useCurrency()
  const isEdit = Boolean(ingredient)
  const isOrgView = branchName === null
  const [formError, setFormError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState("presentaciones")

  // Publicación del insumo como artículo del POS.
  const [posEnabled, setPosEnabled] = useState(Boolean(ingredient?.soldItemId))
  const [posCategoryId, setPosCategoryId] = useState("")
  const [posPrice, setPosPrice] = useState("")
  const [posTaxRate, setPosTaxRate] = useState<number | null>(null)
  const [posSnapshot, setPosSnapshot] = useState({
    categoryId: "",
    price: "",
    taxRate: null as number | null,
    presentations: "",
  })

  // Borrador: lo que se escribe se guarda al cerrar y se recupera al reabrir.
  // Se descarta solo cuando el formulario se guarda con éxito.
  const draftKey = ingredient ? `ingredient:${ingredient.id}` : "ingredient:new"
  const [draft, setDraft] = useState(() =>
    readDraft<Record<string, string>>(draftKey)
  )
  const formRef = useRef<HTMLFormElement>(null)
  // Cambiar la clave remonta el formulario: así los campos no controlados
  // vuelven a su `defaultValue` cuando se limpian.
  const [formKey, setFormKey] = useState(0)
  const [ingredientNotes, setIngredientNotes] = useState(
    () => draft?.notes ?? ingredient?.notes ?? ""
  )

  // Imagen principal del insumo. Vive en la galería de medios de la entidad.
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imageAssetId, setImageAssetId] = useState<string | null>(null)
  const imageTouchedRef = useRef(false)
  const imageObjectUrlRef = useRef<string | null>(null)

  // Las presentaciones se activan a demanda; con una sola presentación los
  // campos de stock/costo viven a nivel del insumo.
  const [presentationsEnabled, setPresentationsEnabled] = useState(
    () =>
      (ingredient?.presentations?.filter(
        (presentation) => presentation.isActive
      ).length ?? 0) > 1
  )

  // Receta de producción del insumo (la que lo genera).
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const [recipeEnabled, setRecipeEnabled] = useState(false)
  const [recipeRows, setRecipeRows] = useState<RecipeRow[]>([])
  /** `null` = receta común; si no, id de presentación o `draft:<key>`. */
  const [recipeScope, setRecipeScope] = useState<string | null>(null)
  const [recipeYield, setRecipeYield] = useState("1")
  const [recipeNotes, setRecipeNotes] = useState("")
  const [recipeLoading, setRecipeLoading] = useState(Boolean(ingredient?.id))
  const [initialRecipeSignature, setInitialRecipeSignature] = useState("")

  const [presentations, setPresentations] = useState<PresentationDraft[]>(() => {
    const saved = (ingredient?.presentations ?? []).filter(
      (presentation) => presentation.isActive
    )

    if (saved.length > 0) {
      return saved.map((presentation) => ({
        key: presentation.id,
        id: presentation.id,
        name: presentation.name,
        isDefault: presentation.isDefault,
        isActive: true,
        unitCost: presentation.unitCost ?? "",
        minStock: presentation.minStock ?? "",
        maxStock: presentation.maxStock ?? "",
        locationId: presentation.location?.id ?? "",
        extraPrice:
          presentation.extraPrice && Number(presentation.extraPrice) !== 0
            ? presentation.extraPrice
            : "",
        posPrice: "",
        imageUrl: presentation.imageUrl ?? null,
        imageAssetId: presentation.imageAssetId ?? null,
        imageFile: null,
        imagePreviewUrl: null,
        imageRemoved: false,
      }))
    }

    return [
      {
        key: "presentation-default",
        name: "",
        isDefault: true,
        isActive: true,
        unitCost: "",
        minStock: "",
        maxStock: "",
        locationId: "",
        extraPrice: "",
        posPrice: "",
        imageUrl: null,
        imageAssetId: null,
        imageFile: null,
        imagePreviewUrl: null,
        imageRemoved: false,
      },
    ]
  })

  function updatePresentation(
    key: string,
    changes: Partial<PresentationDraft>
  ) {
    setPresentations((current) =>
      current.map((row) => {
        if (row.key !== key) {
          return changes.isDefault ? { ...row, isDefault: false } : row
        }

        return { ...row, ...changes }
      })
    )
  }

  function addPresentation() {
    setPresentations((current) => {
      return [
        ...current,
        {
          key: `presentation-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: "",
          isDefault: current.length === 0,
          isActive: true,
          unitCost: "",
          minStock: "",
          maxStock: "",
          locationId: "",
          extraPrice: "",
          posPrice: "",
          imageUrl: null,
          imageAssetId: null,
          imageFile: null,
          imagePreviewUrl: null,
          imageRemoved: false,
        },
      ]
    })
  }

  function removePresentation(key: string) {
    setPresentations((current) => {
      if (current.length <= 1) return current

      const target = current.find((row) => row.key === key)
      if (target?.imagePreviewUrl) URL.revokeObjectURL(target.imagePreviewUrl)

      const next = current.filter((row) => row.key !== key)
      if (next.length > 0 && !next.some((row) => row.isDefault)) {
        next[0] = { ...next[0], isDefault: true }
      }
      return next
    })
  }

  function handlePresentationImageSelect(key: string, file: File) {
    const url = URL.createObjectURL(file)

    setPresentations((current) =>
      current.map((row) => {
        if (row.key !== key) return row

        if (row.imagePreviewUrl) URL.revokeObjectURL(row.imagePreviewUrl)

        return {
          ...row,
          imageFile: file,
          imagePreviewUrl: url,
          imageRemoved: false,
        }
      })
    )
  }

  function handlePresentationImageRemove(key: string) {
    setPresentations((current) =>
      current.map((row) => {
        if (row.key !== key) return row

        if (row.imagePreviewUrl) URL.revokeObjectURL(row.imagePreviewUrl)

        return {
          ...row,
          imageUrl: null,
          imageFile: null,
          imagePreviewUrl: null,
          imageRemoved: Boolean(row.imageAssetId),
        }
      })
    )
  }

  function setDefaultPresentation(key: string) {
    setPresentations((current) =>
      current.map((row) => ({ ...row, isDefault: row.key === key }))
    )
  }

  function movePresentation(fromKey: string, toKey: string) {
    setPresentations((current) => {
      const from = current.findIndex((row) => row.key === fromKey)
      const to = current.findIndex((row) => row.key === toKey)

      if (from < 0 || to < 0 || from === to) return current

      const next = [...current]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  function handlePresentationDragEnd(event: DragEndEvent) {
    const { active, over } = event

    if (!over || active.id === over.id) return

    movePresentation(String(active.id), String(over.id))
  }

  function handleImageSelect(file: File) {
    imageTouchedRef.current = true

    if (imageObjectUrlRef.current) {
      URL.revokeObjectURL(imageObjectUrlRef.current)
    }

    const url = URL.createObjectURL(file)
    imageObjectUrlRef.current = url

    setImageFile(file)
    setImagePreview(url)
  }

  function handleImageRemove() {
    imageTouchedRef.current = true

    if (imageObjectUrlRef.current) {
      URL.revokeObjectURL(imageObjectUrlRef.current)
      imageObjectUrlRef.current = null
    }

    setImageFile(null)
    setImagePreview(null)
  }

  function handlePresentationsToggle(next: boolean) {
    if (next) {
      const form = formRef.current

      if (form) {
        const values = formValues(form)

        setPresentations((current) => {
          const defaultIndex = current.findIndex((row) => row.isDefault)
          const targetIndex = defaultIndex >= 0 ? defaultIndex : 0

          return current.map((row, index) =>
            index === targetIndex
              ? {
                  ...row,
                  unitCost: values.unitCost ?? row.unitCost,
                  minStock: values.minStock ?? row.minStock,
                  maxStock: values.maxStock ?? row.maxStock,
                  locationId: values.locationId ?? row.locationId,
                  posPrice: row.posPrice || posPrice,
                }
              : row
          )
        })
      }
    } else {
      // Al desactivarlas se conserva la principal como presentación única; sus
      // valores pasan a los campos globales del insumo.
      const single =
        presentations.find((row) => row.isDefault) ??
        presentations.find((row) => row.isActive) ??
        presentations[0]

      if (single) {
        setDraft((current) => ({
          ...(current ?? {}),
          unitCost: single.unitCost,
          minStock: single.minStock,
          maxStock: single.maxStock,
          locationId: single.locationId,
        }))
        setPosPrice(single.posPrice)
        setFormKey((key) => key + 1)
      }
    }

    setPresentationsEnabled(next)

    if (next && presentations.length === 0) {
      addPresentation()
    }
  }

  useEffect(() => {
    if (!ingredient?.id) return

    let cancelled = false

    void getMediaGallery("INGREDIENT", ingredient.id).then((result) => {
      if (
        cancelled ||
        imageTouchedRef.current ||
        !result.ok ||
        !result.data
      ) {
        return
      }

      const firstImage = result.data.assets.find(
        (asset) => asset.kind === "IMAGE"
      )

      if (!firstImage) return

      setImagePreview(firstImage.url)
      setImageAssetId(firstImage.id)
    })

    return () => {
      cancelled = true
    }
  }, [ingredient?.id])

  const presentationsRef = useRef(presentations)

  useEffect(() => {
    presentationsRef.current = presentations
  }, [presentations])

  useEffect(() => {
    if (!ingredient?.id || !ingredient.soldItemId) return
    let cancelled = false

    void getIngredientPos(ingredient.id).then((result) => {
      if (cancelled || !result.ok || !result.data) return

      const basePrice = String(result.data.price)
      const savedPresentations = result.data.presentations ?? []
      const nextPresentations = presentationsRef.current.map((row) => {
        if (!row.id) return row

        if (row.isDefault) {
          return { ...row, posPrice: basePrice }
        }

        const saved = savedPresentations.find(
          (presentation) => presentation.presentationId === row.id
        )

        return { ...row, posPrice: saved ? String(saved.price) : "" }
      })

      setPosEnabled(true)
      setPosCategoryId(result.data.categoryId ?? "")
      setPosPrice(basePrice)
      setPosTaxRate(result.data.taxRate ?? null)
      setPresentations(nextPresentations)
      setPosSnapshot({
        categoryId: result.data.categoryId ?? "",
        price: basePrice,
        taxRate: result.data.taxRate ?? null,
        presentations: posPresentationSignature(
          nextPresentations
            .map((row, index) => ({ row, index }))
            .filter(({ row }) => row.isActive)
            .map(({ row, index }) => ({
              presentationId: row.id,
              name: row.name.trim() || `Presentación ${index + 1}`,
              price: row.posPrice,
            }))
        ),
      })
    })

    return () => {
      cancelled = true
    }
  }, [ingredient?.id, ingredient?.soldItemId])

  useEffect(() => {
    return () => {
      if (imageObjectUrlRef.current) {
        URL.revokeObjectURL(imageObjectUrlRef.current)
      }
    }
  }, [])

  useEffect(() => {
    return () => {
      for (const row of presentationsRef.current) {
        if (row.imagePreviewUrl) URL.revokeObjectURL(row.imagePreviewUrl)
      }
    }
  }, [])

  const { pending, error, run } = useActionForm(() => {
    clearDraft(draftKey)
    onOpenChange(false)
    router.refresh()
  })

  // Unidad visible: se puede cambiar en cualquier momento. La API guarda los
  // valores en la unidad canónica de la dimensión, así que no se reescriben.
  const [displayUnit, setDisplayUnit] = useState<UnitCode>(
    (draft?.displayUnit as UnitCode | undefined) ??
      ingredient?.displayUnit ??
      "UNIT"
  )
  const unitSymbol = unitLabel(displayUnit)

  const ingredientRef = useRef(ingredient)

  useEffect(() => {
    ingredientRef.current = ingredient
  }, [ingredient])

  function handleRecipeToggle(next: boolean) {
    setRecipeEnabled(next)

    if (next) {
      setRecipeRows((current) =>
        current.length > 0 ? current : [emptyRecipeRow()]
      )
    } else {
      setRecipeScope(null)

      if (activeTab === "notas") setActiveTab("presentaciones")
    }
  }

  useEffect(() => {
    if (!ingredient?.id) return

    let cancelled = false

    void getIngredientRecipe(ingredient.id).then((result) => {
      if (cancelled) return

      setRecipeLoading(false)

      if (!result.ok) return

      const found = result.data
      const source = ingredientRef.current

      setRecipe(found ?? null)
      setRecipeEnabled(Boolean(found?.ingredients.length))

      const rows = found ? recipeRowsFrom(found) : []
      const notes = found?.notes ?? ""
      const yieldValue = found
        ? recipeYieldIn(found, source?.displayUnit ?? "UNIT")
        : "1"

      setRecipeRows(rows)
      setRecipeNotes(notes)
      setRecipeYield(yieldValue)
      setInitialRecipeSignature(
        recipeSignature(
          rows,
          yieldValue,
          notes,
          found?.name ?? source?.name ?? ""
        )
      )
    })

    return () => {
      cancelled = true
    }
  }, [ingredient?.id])

  // Los insumos core conservan el nombre y la categoría sugeridos.
  const coreLocked = Boolean(ingredient && isCoreProductName(ingredient.name))
  // Al editar solo se ofrecen unidades de la misma dimensión: la API rechaza
  // cambiar de masa a volumen o conteo.
  const unitChoices = isEdit
    ? unitsOfDimension(ingredient?.displayUnit ?? "UNIT")
    : undefined
  const unitItems = unitChoices
    ? unitChoices.map((unit) => ({ value: unit.code, label: unit.symbol }))
    : UNIT_SELECT_ITEMS

  const categoryItems = categories
    .filter((c) => c.isActive)
    .map((c) => ({ value: c.id, label: c.name }))

  const locationItems = locations
    .filter((l) => l.isActive)
    .map((l) => ({ value: l.id, label: l.name }))

  const posCategoryItems = articleCategories
    .filter((category) => category.isActive)
    .map((category) => ({ value: category.id, label: category.name }))

  function handlePosToggle(next: boolean) {
    setPosEnabled(next)

    if (next && !posCategoryId) {
      setPosCategoryId(posCategoryItems[0]?.value ?? "")
    }
  }

  // Alcance de la receta: insumos comunes + insumos propios de cada
  // presentación del insumo producido.
  const presentationScopes = presentations
    .filter((row) => row.isActive)
    .map((row, index) => ({
      scope: row.id ?? `draft:${row.key}`,
      name: row.name.trim() || `Presentación ${index + 1}`,
    }))

  const showRecipeScopes =
    presentationsEnabled && presentationScopes.length > 0

  const activeRecipeScope =
    showRecipeScopes &&
    presentationScopes.some(
      (presentation) => presentation.scope === recipeScope
    )
      ? recipeScope
      : null

  const commonRecipeRows = recipeRows.filter((row) => row.variantId === null)
  const scopedRecipeRows = activeRecipeScope
    ? recipeRows.filter((row) => row.variantId === activeRecipeScope)
    : []

  function setRecipeRowsForScope(scope: string | null, next: RecipeRow[]) {
    setRecipeRows((current) => [
      ...current.filter((row) => (row.variantId ?? null) !== scope),
      ...next.map((row) => ({
        ...row,
        variantId: scope,
        scopeKind: scope ? ("presentation" as const) : null,
      })),
    ])
  }

  /** Guarda lo escrito antes de cerrar para poder recuperarlo al reabrir. */
  function handleOpenChange(next: boolean) {
    if (!next && formRef.current) {
      writeDraft(draftKey, { ...formValues(formRef.current), displayUnit })
    }

    onOpenChange(next)
  }

  /** Devuelve los campos a su valor inicial y descarta el borrador. */
  function handleClear() {
    clearDraft(draftKey)
    setDraft(null)
    setIngredientNotes("")
    setDisplayUnit(ingredient?.displayUnit ?? "UNIT")
    setFormError(null)
    setFormKey((key) => key + 1)

    if (imageObjectUrlRef.current) {
      URL.revokeObjectURL(imageObjectUrlRef.current)
      imageObjectUrlRef.current = null
    }

    setImagePreview(null)
    setImageFile(null)
    setImageAssetId(null)
    imageTouchedRef.current = false

    setPosEnabled(false)
    setPosCategoryId("")
    setPosPrice("")
    setPosTaxRate(null)
    setPosSnapshot({
      categoryId: "",
      price: "",
      taxRate: null,
      presentations: "",
    })

    for (const row of presentations) {
      if (row.imagePreviewUrl) URL.revokeObjectURL(row.imagePreviewUrl)
    }

    setPresentationsEnabled(false)
    setPresentations([
      {
        key: "presentation-default",
        name: "",
        isDefault: true,
        isActive: true,
        unitCost: "",
        minStock: "",
        maxStock: "",
        locationId: "",
        extraPrice: "",
        posPrice: "",
        imageUrl: null,
        imageAssetId: null,
        imageFile: null,
        imagePreviewUrl: null,
        imageRemoved: false,
      },
    ])

    setRecipe(null)
    setRecipeEnabled(false)
    setRecipeScope(null)
    setActiveTab("presentaciones")
    setRecipeRows([])
    setRecipeNotes("")
    setRecipeYield("1")
    setInitialRecipeSignature("")
  }

  /**
   * Cambiar la unidad visible no toca la BD, pero los valores del formulario se
   * reescriben para que representen la misma cantidad física.
   */
  function handleUnitChange(next: UnitCode) {
    if (next === displayUnit) return

    const form = formRef.current

    if (form) {
      const values = formValues(form)

      const quantities = ["minStock", "maxStock"]
      for (const field of quantities) {
        const raw = values[field]
        if (!raw) continue
        const parsed = Number(raw.replace(",", "."))
        if (!Number.isFinite(parsed)) continue
        const converted = convertUnitValue(parsed, displayUnit, next)
        if (converted !== null) values[field] = String(converted)
      }

      if (values.unitCost) {
        const parsed = Number(values.unitCost.replace(",", "."))
        // El costo por unidad se mueve al revés que la cantidad.
        const converted = Number.isFinite(parsed)
          ? convertUnitValue(parsed, next, displayUnit)
          : null
        if (converted !== null) values.unitCost = String(converted)
      }

      setDraft(values)
    }

    setRecipeYield((current) => {
      const value = Number(current)
      if (!Number.isFinite(value)) return current

      const converted = convertUnitValue(value, displayUnit, next)
      return converted === null ? current : String(converted)
    })

    setPresentations((current) =>
      current.map((row) => {
        const convert = (
          raw: string,
          from: UnitCode,
          to: UnitCode
        ): string => {
          if (!raw.trim()) return raw

          const value = Number(raw.replace(",", "."))
          if (!Number.isFinite(value)) return raw

          const converted = convertUnitValue(value, from, to)
          return converted === null ? raw : String(converted)
        }

        return {
          ...row,
          minStock: convert(row.minStock, displayUnit, next),
          maxStock: convert(row.maxStock, displayUnit, next),
          unitCost: convert(row.unitCost, next, displayUnit),
        }
      })
    )

    setDisplayUnit(next)
    setFormKey((key) => key + 1)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        mobile="full"
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0! sm:max-w-3xl"
      >
        <form
          key={`${ingredient?.id ?? "nuevo"}-${formKey}`}
          ref={formRef}
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            const formData = new FormData(event.currentTarget)

            const name = String(formData.get("name") ?? "").trim()
            if (!name) {
              setFormError("Escribe el nombre del insumo.")
              return
            }

            if (!formData.get("displayUnit")) {
              setFormError("Selecciona la unidad.")
              return
            }

            if (!formData.get("categoryId")) {
              setFormError("Selecciona una categoría.")
              return
            }

            const readNumber = (key: string) => {
              const raw = String(formData.get(key) ?? "").trim()
              if (!raw) return undefined
              const parsed = Number(raw.replace(",", "."))
              return Number.isFinite(parsed) ? parsed : undefined
            }

            const nextDisplayUnit = String(
              formData.get("displayUnit") ?? ""
            ) as UnitCode
            const nextCategoryId = String(
              formData.get("categoryId") ?? ""
            ).trim()
            const nextLocationId = String(
              formData.get("locationId") ?? ""
            ).trim()
            const minStock = readNumber("minStock")
            const maxStock = readNumber("maxStock")
            const unitCost = readNumber("unitCost")

            const presentationInputs = presentationsEnabled
              ? presentations.map((row, index) => ({
                  ...(row.id ? { id: row.id } : {}),
                  name: row.name.trim() || `Presentación ${index + 1}`,
                  isDefault: row.isDefault,
                  isActive: row.isActive,
                  sortOrder: index,
                  unitCost:
                    row.unitCost.trim() === ""
                      ? null
                      : Number(row.unitCost.replace(",", ".")),
                  minStock:
                    row.minStock.trim() === ""
                      ? null
                      : Number(row.minStock.replace(",", ".")),
                  maxStock:
                    row.maxStock.trim() === ""
                      ? null
                      : Number(row.maxStock.replace(",", ".")),
                  locationId: row.locationId || null,
                  extraPrice:
                    row.extraPrice.trim() === ""
                      ? 0
                      : Number(row.extraPrice.replace(",", ".")),
                }))
              : [
                  (() => {
                    const single =
                      presentations.find((row) => row.isDefault) ??
                      presentations.find((row) => row.isActive) ??
                      presentations[0]

                    return {
                      ...(single?.id ? { id: single.id } : {}),
                      name: single?.name.trim() || "Presentación 1",
                      isDefault: true,
                      isActive: true,
                      sortOrder: 0,
                      unitCost: unitCost ?? null,
                      minStock: minStock ?? null,
                      maxStock: maxStock ?? null,
                      locationId: nextLocationId || null,
                      extraPrice:
                        Number(
                          (single?.extraPrice ?? "0").replace(",", ".")
                        ) || 0,
                    }
                  })(),
                ]

            if (!presentationInputs.some((row) => row.isDefault)) {
              setFormError("Marca una presentación como principal.")
              return
            }

            let pos: IngredientPosInput | undefined

            if (posEnabled) {
              if (!posCategoryId) {
                setFormError(
                  "Selecciona la categoría del artículo en el POS."
                )
                return
              }

              if (presentationsEnabled) {
                const defaultRow =
                  presentations.find((row) => row.isDefault) ??
                  presentations.find((row) => row.isActive) ??
                  presentations[0]
                const basePrice = Number(
                  (defaultRow?.posPrice ?? "").replace(",", ".")
                )

                if (
                  !defaultRow?.posPrice.trim() ||
                  !Number.isFinite(basePrice) ||
                  basePrice < 0
                ) {
                  setFormError(
                    "Indica el precio de la presentación principal en el POS."
                  )
                  return
                }

                const priceRows = presentations
                  .map((row, index) => ({ row, index }))
                  .filter(
                    ({ row }) =>
                      row.isActive &&
                      !row.isDefault &&
                      row.posPrice.trim() !== ""
                  )

                for (const { row, index } of priceRows) {
                  const value = Number(row.posPrice.replace(",", "."))

                  if (!Number.isFinite(value) || value < 0) {
                    setFormError(
                      `Indica un precio válido para la presentación ${index + 1}.`
                    )
                    return
                  }
                }

                pos = {
                  categoryId: posCategoryId,
                  price: basePrice,
                  ...(posTaxRate !== null ? { taxRate: posTaxRate } : {}),
                  ...(priceRows.length > 0
                    ? {
                        presentations: priceRows.map(({ row, index }) => ({
                          ...(row.id
                            ? { presentationId: row.id }
                            : {}),
                          name:
                            row.name.trim() ||
                            `Presentación ${index + 1}`,
                          price: Number(row.posPrice.replace(",", ".")),
                          priceOverridden: true,
                        })),
                      }
                    : {}),
                }
              } else {
                const price = Number(posPrice.replace(",", "."))

                if (
                  !posPrice.trim() ||
                  !Number.isFinite(price) ||
                  price < 0
                ) {
                  setFormError("Indica un precio válido para el POS.")
                  return
                }

                pos = {
                  categoryId: posCategoryId,
                  price,
                  ...(posTaxRate !== null ? { taxRate: posTaxRate } : {}),
                }
              }
            }

            setFormError(null)

            const recipeIngredients: Array<{
              ingredientId: string
              quantity: number
              unit?: UnitCode
              presentationId?: string | null
              label?: string
              isOptional?: boolean
              /** `null` = común; si no, presentación (id o `draft:<key>`). */
              scope: string | null
            }> = []
            const seenRecipeIngredients = new Set<string>()
            let recipeError: string | null = null

            for (const row of recipeEnabled ? recipeRows : []) {
              const hasIngredient = Boolean(row.ingredientId)
              const hasQuantity = row.quantity.trim() !== ""
              const scope = row.variantId ?? null

              if (!hasIngredient && !hasQuantity) continue

              // Sin presentaciones activas solo se guarda la receta común.
              if (!presentationsEnabled && scope) continue

              if (!hasIngredient) {
                recipeError = "Selecciona el insumo de cada fila de la receta."
                break
              }

              const quantity = Number(row.quantity.replace(",", "."))

              if (!Number.isFinite(quantity) || quantity <= 0) {
                recipeError = "Indica una cantidad válida en la receta."
                break
              }

              const key = `${scope ?? "common"}:${row.ingredientId}`

              if (seenRecipeIngredients.has(key)) {
                recipeError = scope
                  ? "Un insumo está repetido en la misma presentación."
                  : "Un insumo está repetido en la receta común."
                break
              }

              seenRecipeIngredients.add(key)
              recipeIngredients.push({
                ingredientId: row.ingredientId,
                quantity,
                ...(row.unit ? { unit: row.unit as UnitCode } : {}),
                ...(row.presentationId
                  ? { presentationId: row.presentationId }
                  : {}),
                ...(row.label.trim() ? { label: row.label.trim() } : {}),
                ...(row.isOptional ? { isOptional: true } : {}),
                scope,
              })
            }

            const yieldValue = Number(recipeYield.replace(",", "."))
            const hasRecipeDraft =
              recipeEnabled &&
              (Boolean(recipe) || recipeIngredients.length > 0)

            if (recipeError) {
              setFormError(recipeError)
              return
            }

            if (
              hasRecipeDraft &&
              (!Number.isFinite(yieldValue) || yieldValue <= 0)
            ) {
              setFormError("Indica el rendimiento de la receta.")
              return
            }

            const recipeNeedsSave =
              hasRecipeDraft &&
              recipeSignature(recipeRows, recipeYield, recipeNotes, name) !==
                initialRecipeSignature

            const normalizePresentationNumber = (
              value: string | number | null | undefined
            ) =>
              value === null || value === undefined || value === ""
                ? ""
                : String(Number(value))

            const currentPresentationSignature = JSON.stringify(
              (ingredient?.presentations ?? []).map((presentation) => [
                presentation.id,
                presentation.name.trim(),
                presentation.isDefault,
                presentation.isActive,
                normalizePresentationNumber(presentation.unitCost),
                normalizePresentationNumber(presentation.minStock),
                normalizePresentationNumber(presentation.maxStock),
                presentation.location?.id ?? "",
                normalizePresentationNumber(presentation.extraPrice),
              ])
            )
            const nextPresentationSignature = JSON.stringify(
              presentationInputs.map((presentation) => [
                presentation.id ?? "",
                presentation.name,
                presentation.isDefault,
                presentation.isActive,
                normalizePresentationNumber(presentation.unitCost),
                normalizePresentationNumber(presentation.minStock),
                normalizePresentationNumber(presentation.maxStock),
                presentation.locationId ?? "",
                normalizePresentationNumber(presentation.extraPrice),
              ])
            )

            const imageChanged =
              Boolean(imageFile) || Boolean(imageAssetId && !imagePreview)
            const presentationImagesChanged =
              presentationsEnabled &&
              presentations.some(
                (row) => Boolean(row.imageFile) || row.imageRemoved
              )

            async function persistImage(ingredientId: string) {
              if (imageFile) {
                const uploaded = await uploadIngredientImage(
                  ingredientId,
                  imageFile
                )

                if (!uploaded.ok) {
                  return {
                    ok: false,
                    message:
                      uploaded.message ?? "No se pudo subir la imagen.",
                  }
                }

                if (imageAssetId) {
                  const removed = await removeMedia(imageAssetId)

                  if (!removed.ok) {
                    toast.error(
                      removed.message ??
                        "La imagen nueva se guardó, pero no se pudo quitar la anterior."
                    )
                  } else {
                    setImageAssetId(null)
                  }
                }

                setImageFile(null)

                return { ok: true }
              }

              if (!imagePreview && imageAssetId) {
                const removed = await removeMedia(imageAssetId)

                if (!removed.ok) {
                  return {
                    ok: false,
                    message:
                      removed.message ?? "No se pudo quitar la imagen.",
                  }
                }

                setImageAssetId(null)
              }

              return { ok: true }
            }

            async function persistPresentationImages(
              savedPresentations?: IngredientPresentationSummary[]
            ) {
              if (!presentationsEnabled) return

              for (const [index, row] of presentations.entries()) {
                const presentationId =
                  row.id ??
                  savedPresentations?.find(
                    (presentation) =>
                      presentation.name ===
                      (row.name.trim() || `Presentación ${index + 1}`)
                  )?.id

                if (!presentationId) continue

                if (row.imageFile) {
                  // El límite de imágenes es por elemento: se libera la ranura
                  // de la imagen anterior antes de subir el reemplazo.
                  if (row.imageAssetId) {
                    const removed = await removeMedia(row.imageAssetId)

                    if (!removed.ok) {
                      toast.error(
                        removed.message ??
                          "No se pudo reemplazar la imagen de la presentación."
                      )
                      continue
                    }
                  }

                  const uploaded =
                    await uploadIngredientPresentationImage(
                      presentationId,
                      row.imageFile
                    )

                  if (!uploaded.ok) {
                    toast.error(
                      uploaded.message ??
                        "No se pudo guardar la imagen de la presentación."
                    )
                  }
                } else if (row.imageRemoved && row.imageAssetId) {
                  const removed = await removeMedia(row.imageAssetId)

                  if (!removed.ok) {
                    toast.error(
                      removed.message ??
                        "No se pudo quitar la imagen de la presentación."
                    )
                  }
                }
              }
            }

            async function persistRecipe(
              ingredientId: string,
              ingredientName: string,
              savedPresentations?: IngredientPresentationSummary[]
            ) {
              if (!recipeNeedsSave) return { ok: true }

              function resolveScopeId(scope: string | null) {
                if (!scope) return null
                if (!scope.startsWith("draft:")) return scope

                const draftKey = scope.slice("draft:".length)
                const draft = presentations.find(
                  (row) => row.key === draftKey
                )
                const saved = draft
                  ? savedPresentations?.find(
                      (row) => row.name === draft.name.trim()
                    )
                  : null

                return saved?.id
              }

              const mappedIngredients: RecipeIngredientInput[] = []

              for (const line of recipeIngredients) {
                const scopePresentationId = resolveScopeId(line.scope)

                if (scopePresentationId === undefined) {
                  return {
                    ok: false,
                    message:
                      "No se pudieron vincular las presentaciones con la receta. Guarda de nuevo.",
                  }
                }

                mappedIngredients.push({
                  ingredientId: line.ingredientId,
                  quantity: line.quantity,
                  ...(line.unit ? { unit: line.unit } : {}),
                  ...(line.presentationId
                    ? { presentationId: line.presentationId }
                    : {}),
                  ...(line.label ? { label: line.label } : {}),
                  ...(line.isOptional ? { isOptional: true } : {}),
                  ...(scopePresentationId
                    ? { scopePresentationId }
                    : {}),
                })
              }

              const payload = {
                name: ingredientName,
                notes: recipeNotes.trim() || null,
                ingredients: mappedIngredients,
                produce: {
                  ingredientId,
                  displayUnit: nextDisplayUnit,
                  yieldQuantity: yieldValue,
                },
              }

              if (recipe) {
                return updateRecipe(recipe.id, payload)
              }

              if (mappedIngredients.length === 0) {
                return { ok: true }
              }

              return createRecipe(payload)
            }

            if (!ingredient) {
              run(async () => {
                const created = await createIngredient(
                  formData,
                  pos,
                  presentationInputs
                )

                if (!created.ok || !created.data?.id) return created

                const imageResult = await persistImage(created.data.id)

                if (!imageResult.ok) {
                  toast.error(
                    imageResult.message ??
                      "El insumo se creó, pero no se pudo guardar la imagen."
                  )
                }

                await persistPresentationImages(created.data.presentations)

                const recipeResult = await persistRecipe(
                  created.data.id,
                  name,
                  created.data.presentations
                )

                if (!recipeResult.ok) {
                  toast.error(
                    recipeResult.message ??
                      "El insumo se creó, pero no se pudo guardar la receta."
                  )
                }

                return { ok: true }
              })
              return
            }

            // Solo se envían los campos que cambiaron respecto al insumo.
            const changes: Partial<IngredientUpdateInput> = {
              ...(sameText(ingredient.name, name) ? {} : { name }),
              ...(ingredient.displayUnit === nextDisplayUnit
                ? {}
                : { displayUnit: nextDisplayUnit }),
              ...((ingredient.category?.id ?? "") === nextCategoryId
                ? {}
                : { categoryId: nextCategoryId }),
              ...((ingredient.location?.id ?? "") === nextLocationId
                ? {}
                : { locationId: nextLocationId }),
              ...(sameText(ingredient.notes ?? "", ingredientNotes.trim())
                ? {}
                : { notes: ingredientNotes.trim() }),
              ...(minStock === undefined ||
              sameNumber(ingredient.minStock, minStock)
                ? {}
                : { minStock }),
              ...(maxStock === undefined ||
              sameNumber(ingredient.maxStock, maxStock)
                ? {}
                : { maxStock }),
              ...(unitCost === undefined ||
              sameNumber(ingredient.unitCost, unitCost)
                ? {}
                : { unitCost }),
              ...(currentPresentationSignature === nextPresentationSignature
                ? {}
                : { presentations: presentationInputs }),
            }

            const presentationPosSignature = posPresentationSignature(
              presentations
                .map((row, index) => ({ row, index }))
                .filter(({ row }) => row.isActive)
                .map(({ row, index }) => ({
                  presentationId: row.id,
                  name: row.name.trim() || `Presentación ${index + 1}`,
                  price: row.posPrice,
                }))
            )
            const posChanged =
              posEnabled &&
              (posCategoryId !== posSnapshot.categoryId ||
                (presentationsEnabled
                  ? presentationPosSignature !== posSnapshot.presentations
                  : posPrice.trim() !== posSnapshot.price))

            if (
              isEmptyPatch(changes) &&
              !recipeNeedsSave &&
              !imageChanged &&
              !presentationImagesChanged &&
              !posChanged
            ) {
              toast.info("Sin cambios")
              onOpenChange(false)
              return
            }

            run(async () => {
              let savedPresentations: IngredientPresentationSummary[] | undefined

              if (!isEmptyPatch(changes)) {
                const updated = await updateIngredient(
                  ingredient.id,
                  changes
                )

                if (!updated.ok) return updated
                savedPresentations = updated.data?.presentations
              }

              const imageResult = await persistImage(ingredient.id)
              if (!imageResult.ok) return imageResult

              await persistPresentationImages(savedPresentations)

              const recipeResult = await persistRecipe(
                ingredient.id,
                name,
                savedPresentations
              )
              if (!recipeResult.ok) return recipeResult

              if (pos) {
                const posResult = await saveIngredientPos(ingredient.id, pos)
                if (!posResult.ok) return posResult
              }

              return { ok: true }
            })
          }}
        >
          <div className="scroll-fade-y no-scrollbar min-h-0 flex-1 overflow-y-auto p-6">
            <div className="grid gap-6">
              <DialogHeader>
                <DialogTitle>
                  {isEdit ? `Editar ${ingredient?.name}` : "Nuevo insumo"}
                </DialogTitle>
                <DialogDescription>
                  {isEdit
                    ? "El stock solo cambia con ajustes auditables, no editando el insumo."
                    : branchName
                      ? `El stock inicial se registra en ${branchName} como un movimiento de ajuste.`
                      : "En la vista de organización no se puede definir stock inicial. Use una sucursal para dar de alta stock."}
                </DialogDescription>
              </DialogHeader>

              <div className="flex flex-col gap-4">
                <div className="grid gap-4 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
                  <div className="h-56 sm:h-full">
                    <ImageDropzone
                      url={imagePreview}
                      onSelect={handleImageSelect}
                      onRemove={handleImageRemove}
                      disabled={pending}
                      title="Arrastra una imagen o haz clic"
                      description={"JPG, PNG o WebP · máx. 5 MB\nSe recomienda 1:1 (cuadrada)"}
                      hint="Opcional. Es la imagen del insumo."
                      alt="Imagen del insumo"
                    />
                  </div>

                  <div className="flex flex-col gap-3">
                    <fieldset className="w-fit max-w-full min-w-0 rounded-lg border border-dashed px-2 pt-1 pb-2">
                      <legend className="px-1 text-[10px] font-medium text-muted-foreground">
                        Guardar como
                      </legend>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            aria-pressed={!posEnabled}
                            className={cn(
                              "h-7 gap-1.5 px-2.5 text-xs",
                              primaryChipClass(!posEnabled)
                            )}
                            disabled={pending}
                            onClick={() => handlePosToggle(false)}
                          >
                            Insumo
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            aria-pressed={posEnabled}
                            className={cn(
                              "h-7 gap-1.5 px-2.5 text-xs",
                              primaryChipClass(posEnabled)
                            )}
                            disabled={
                              pending ||
                              (!ingredient?.soldItemId &&
                                posCategoryItems.length === 0)
                            }
                            onClick={() => handlePosToggle(true)}
                          >
                            Insumo + POS
                          </Button>
                        </div>
                      </div>
                    </fieldset>

                    <div className="grid gap-3 sm:grid-cols-[3fr_2fr]">
                      <Field>
                        <FieldLabel htmlFor="ingredient-name">
                          Nombre <span className="text-destructive">*</span>
                        </FieldLabel>
                        <Input
                          id="ingredient-name"
                          name="name"
                          defaultValue={draft?.name ?? ingredient?.name ?? ""}
                          required
                          maxLength={120}
                          placeholder="Leche"
                          disabled={coreLocked}
                        />
                        {coreLocked ? (
                          <p className="text-xs text-muted-foreground">
                            El nombre de un insumo sugerido no se puede editar.
                          </p>
                        ) : null}
                      </Field>

                      <Field>
                        <FieldLabel htmlFor="ingredient-unit">
                          Unidad <span className="text-destructive">*</span>
                        </FieldLabel>
                        <Select
                          name="displayUnit"
                          value={displayUnit}
                          onValueChange={(value) =>
                            handleUnitChange((value as UnitCode) ?? "UNIT")
                          }
                          items={unitItems}
                        >
                          <SelectTrigger
                            id="ingredient-unit"
                            className="w-full"
                            aria-label="Unidad"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <UnitOptions dimension={unitChoices?.[0]?.dimension} />
                          </SelectContent>
                        </Select>
                      </Field>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field>
                        <FieldLabel htmlFor="ingredient-category">
                          Categoría <span className="text-destructive">*</span>
                        </FieldLabel>
                        <Select
                          name="categoryId"
                          defaultValue={
                            draft?.categoryId ?? ingredient?.category?.id ?? ""
                          }
                          items={categoryItems}
                          disabled={coreLocked}
                        >
                          <SelectTrigger
                            id="ingredient-category"
                            className="w-full"
                            aria-label="Categoría"
                          >
                            <SelectValue placeholder="Seleccionar categoría" />
                          </SelectTrigger>
                          <SelectContent>
                            {categoryItems.map((cat) => (
                              <SelectItem key={cat.value} value={cat.value}>
                                {cat.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>

                      <Field>
                        <FieldLabel htmlFor="ingredient-location">Ubicación</FieldLabel>
                        <Select
                          name="locationId"
                          defaultValue={
                            draft?.locationId ?? ingredient?.location?.id ?? ""
                          }
                          items={[
                            { value: "", label: "Sin ubicación" },
                            ...locationItems,
                          ]}
                        >
                          <SelectTrigger
                            id="ingredient-location"
                            className="w-full"
                            aria-label="Ubicación"
                          >
                            <SelectValue placeholder="Seleccionar ubicación" />
                          </SelectTrigger>
                          <SelectContent>
                            {locationItems.map((loc) => (
                              <SelectItem key={loc.value} value={loc.value}>
                                {loc.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    </div>

                    {posEnabled && !presentationsEnabled ? (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field>
                          <FieldLabel htmlFor="ingredient-pos-category">
                            Categoría POS{" "}
                            <span className="text-destructive">*</span>
                          </FieldLabel>
                          <Select
                            value={posCategoryId}
                            onValueChange={(value) =>
                              setPosCategoryId(value ?? "")
                            }
                            items={posCategoryItems}
                            disabled={
                              pending || posCategoryItems.length === 0
                            }
                          >
                            <SelectTrigger
                              id="ingredient-pos-category"
                              className="w-full"
                              aria-label="Categoría del artículo en el POS"
                            >
                              <SelectValue placeholder="Seleccionar categoría" />
                            </SelectTrigger>
                            <SelectContent>
                              {posCategoryItems.map((category) => (
                                <SelectItem
                                  key={category.value}
                                  value={category.value}
                                >
                                  {category.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </Field>

                        <Field>
                          <FieldLabel htmlFor="ingredient-pos-price">
                            Precio{" "}
                            <span className="text-destructive">*</span>
                          </FieldLabel>
                          <InputGroup>
                            <InputGroupAddon align="inline-start">
                              <InputGroupText>{currency}</InputGroupText>
                            </InputGroupAddon>
                            <InputGroupInput
                              id="ingredient-pos-price"
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0"
                              value={posPrice}
                              disabled={pending}
                              onChange={(event) =>
                                setPosPrice(event.target.value)
                              }
                            />
                          </InputGroup>
                        </Field>

                        {posCategoryItems.length === 0 ? (
                          <p className="text-xs text-muted-foreground sm:col-span-2">
                            Crea una categoría de artículo en Catálogo para
                            vender el insumo.
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>

                {!presentationsEnabled ? (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {!isOrgView ? (
                      <>
                        {isEdit ? (
                          <Field data-disabled>
                            <FieldLabel htmlFor="ingredient-current-stock">
                              Stock actual
                            </FieldLabel>
                            <InputGroup
                              className="bg-muted dark:bg-muted"
                              data-disabled
                            >
                              <InputGroupInput
                                id="ingredient-current-stock"
                                type="number"
                                min="0"
                                value={ingredient?.currentStock ?? "0"}
                                readOnly
                                className="cursor-not-allowed"
                              />
                              <InputGroupAddon align="inline-end">
                                <InputGroupText>{unitSymbol}</InputGroupText>
                              </InputGroupAddon>
                            </InputGroup>
                          </Field>
                        ) : (
                          <Field>
                            <FieldLabel htmlFor="ingredient-stock">
                              Stock inicial
                            </FieldLabel>
                            <InputGroup>
                              <InputGroupInput
                                id="ingredient-stock"
                                name="currentStock"
                                type="number"
                                min="0"
                                placeholder="0"
                                defaultValue={draft?.currentStock ?? ""}
                              />
                              <InputGroupAddon align="inline-end">
                                <InputGroupText>{unitSymbol}</InputGroupText>
                              </InputGroupAddon>
                            </InputGroup>
                          </Field>
                        )}

                        <Field>
                          <FieldLabel htmlFor="ingredient-unit-cost">
                            Costo unitario
                          </FieldLabel>
                          <InputGroup>
                            <InputGroupAddon align="inline-start">
                              <InputGroupText>$</InputGroupText>
                            </InputGroupAddon>
                            <InputGroupInput
                              id="ingredient-unit-cost"
                              name="unitCost"
                              type="number"
                              min="0"
                              placeholder="0"
                              defaultValue={
                                draft?.unitCost ?? ingredient?.unitCost ?? ""
                              }
                            />
                          </InputGroup>
                        </Field>

                        <Field>
                          <FieldLabel htmlFor="ingredient-min">
                            Stock mínimo
                          </FieldLabel>
                          <InputGroup>
                            <InputGroupInput
                              id="ingredient-min"
                              name="minStock"
                              type="number"
                              min="0"
                              placeholder="0"
                              defaultValue={
                                draft?.minStock ?? ingredient?.minStock ?? ""
                              }
                            />
                            <InputGroupAddon align="inline-end">
                              <InputGroupText>{unitSymbol}</InputGroupText>
                            </InputGroupAddon>
                          </InputGroup>
                        </Field>

                        <Field>
                          <FieldLabel htmlFor="ingredient-max-stock">
                            Stock máximo
                          </FieldLabel>
                          <InputGroup>
                            <InputGroupInput
                              id="ingredient-max-stock"
                              name="maxStock"
                              type="number"
                              min="0"
                              placeholder="0"
                              defaultValue={
                                draft?.maxStock ?? ingredient?.maxStock ?? ""
                              }
                            />
                            <InputGroupAddon align="inline-end">
                              <InputGroupText>{unitSymbol}</InputGroupText>
                            </InputGroupAddon>
                          </InputGroup>
                        </Field>
                      </>
                    ) : (
                      <Field>
                        <FieldLabel htmlFor="ingredient-unit-cost">
                          Costo unitario
                        </FieldLabel>
                        <InputGroup>
                          <InputGroupAddon align="inline-start">
                            <InputGroupText>$</InputGroupText>
                          </InputGroupAddon>
                          <InputGroupInput
                            id="ingredient-unit-cost"
                            name="unitCost"
                            type="number"
                            min="0"
                            placeholder="0"
                            defaultValue={
                              draft?.unitCost ?? ingredient?.unitCost ?? ""
                            }
                          />
                        </InputGroup>
                      </Field>
                    )}
                  </div>
                ) : null}

                <Separator className="bg-border" />

                <Tabs
                  value={activeTab}
                  onValueChange={setActiveTab}
                  className="gap-4"
                >
                  <TabsList>
                    <TabsTrigger value="presentaciones">
                      Presentaciones
                    </TabsTrigger>
                    <TabsTrigger value="receta">Receta</TabsTrigger>
                    {recipeEnabled ? (
                      <TabsTrigger value="notas">Notas</TabsTrigger>
                    ) : null}
                  </TabsList>

                  <TabsContent value="presentaciones" keepMounted>
                    <div className="flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex flex-col gap-1">
                          <Label
                            htmlFor="ingredient-multiple-presentations"
                            className="text-sm font-medium"
                          >
                            Usar presentaciones
                          </Label>
                          <p className="text-xs text-muted-foreground">
                            Actívalo para manejar varias presentaciones con
                            stock, costo y mínimos propios.
                          </p>
                        </div>
                        <Switch
                          id="ingredient-multiple-presentations"
                          checked={presentationsEnabled}
                          onCheckedChange={handlePresentationsToggle}
                          disabled={pending}
                        />
                      </div>

                      {presentationsEnabled ? (
                        <div className="flex flex-col gap-2">
                          <DndContext
                            sensors={sensors}
                            collisionDetection={closestCenter}
                            modifiers={[restrictToVerticalAxis]}
                            onDragEnd={handlePresentationDragEnd}
                          >
                            <SortableContext
                              items={presentations.map((row) => row.key)}
                              strategy={verticalListSortingStrategy}
                            >
                              <RadioGroup
                                value={
                                  presentations.find((row) => row.isDefault)
                                    ?.key ?? ""
                                }
                                onValueChange={setDefaultPresentation}
                                className="flex flex-col gap-2"
                              >
                                {presentations.map((row, index) => {
                                  const rawStock = row.id
                                    ? (ingredient?.presentations?.find(
                                        (presentation) =>
                                          presentation.id === row.id
                                      )?.currentStock ?? "0")
                                    : "0"
                                  const convertedStock =
                                    ingredient &&
                                    ingredient.displayUnit !== displayUnit
                                      ? convertUnitValue(
                                          Number(rawStock),
                                          ingredient.displayUnit,
                                          displayUnit
                                        )
                                      : null
                                  const savedStock =
                                    convertedStock === null
                                      ? rawStock
                                      : String(convertedStock)

                                  return (
                                    <SortablePresentationCard
                                      key={row.key}
                                      row={row}
                                      index={index}
                                      unitSymbol={unitSymbol}
                                      savedStock={savedStock}
                                      disabled={pending}
                                      canRemove={presentations.length > 1}
                                      locationItems={locationItems}
                                      posEnabled={posEnabled}
                                      posCategoryItems={posCategoryItems}
                                      posCategoryId={posCategoryId}
                                      currency={currency}
                                      onPosCategoryChange={setPosCategoryId}
                                      onUpdate={(changes) =>
                                        updatePresentation(row.key, changes)
                                      }
                                      onRemove={() =>
                                        removePresentation(row.key)
                                      }
                                      onImageSelect={(file) =>
                                        handlePresentationImageSelect(
                                          row.key,
                                          file
                                        )
                                      }
                                      onImageRemove={() =>
                                        handlePresentationImageRemove(row.key)
                                      }
                                    />
                                  )
                                })}
                              </RadioGroup>
                            </SortableContext>
                          </DndContext>

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={addPresentation}
                            disabled={pending}
                            className="self-start"
                          >
                            <PlusIcon />
                            Agregar presentación
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </TabsContent>

                  <TabsContent value="receta" keepMounted>
                    <section className="flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex flex-col gap-1">
                          <Label
                            htmlFor="ingredient-recipe"
                            className="text-sm font-medium"
                          >
                            Receta de producción
                          </Label>
                          <p className="text-xs text-muted-foreground">
                            Insumos que se consumen para producir este insumo.
                            Se comparte con el mismo constructor de recetas del
                            catálogo.
                          </p>
                        </div>
                        <Switch
                          id="ingredient-recipe"
                          checked={recipeEnabled}
                          disabled={pending || recipeLoading}
                          onCheckedChange={handleRecipeToggle}
                        />
                      </div>

                      {recipeEnabled ? (
                        recipeLoading ? (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Loader2Icon className="size-4 animate-spin" />
                            Cargando receta…
                          </div>
                        ) : (
                          <>
                            <Separator className="bg-border" />
                            <div className="sm:max-w-56">
                              <Field>
                                <div className="flex items-center gap-1.5">
                                  <FieldLabel htmlFor="ingredient-recipe-yield">
                                    Rendimiento
                                  </FieldLabel>
                                  <InfoHint text="Cantidad de insumo que produce un lote de la receta." />
                                </div>
                                <InputGroup>
                                  <InputGroupInput
                                    id="ingredient-recipe-yield"
                                    type="number"
                                    min="0.0001"
                                    step="any"
                                    value={recipeYield}
                                    onChange={(event) =>
                                      setRecipeYield(event.target.value)
                                    }
                                    disabled={pending}
                                  />
                                  <InputGroupAddon align="inline-end">
                                    <InputGroupText>{unitSymbol}</InputGroupText>
                                  </InputGroupAddon>
                                </InputGroup>
                              </Field>
                            </div>
                            <Separator className="bg-border" />

                            {showRecipeScopes ? (
                              <fieldset className="min-w-0 rounded-lg border border-dashed px-2 pt-1 pb-2">
                                <legend className="px-1 text-[10px] font-medium text-muted-foreground">
                                  Insumos por presentación
                                </legend>
                                <div className="flex flex-wrap items-center gap-1">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    aria-pressed={activeRecipeScope === null}
                                    className={cn(
                                      "h-6 gap-1 px-2 text-[11px]",
                                      primaryChipClass(activeRecipeScope === null)
                                    )}
                                    onClick={() => setRecipeScope(null)}
                                  >
                                    Común
                                  </Button>
                                  {presentationScopes.map((presentation) => {
                                    const count = recipeRows.filter(
                                      (row) =>
                                        row.variantId === presentation.scope
                                    ).length
                                    const active =
                                      activeRecipeScope === presentation.scope

                                    return (
                                      <Button
                                        key={presentation.scope}
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        aria-pressed={active}
                                        className={cn(
                                          "h-6 gap-1 px-2 text-[11px]",
                                          primaryChipClass(active)
                                        )}
                                        onClick={() =>
                                          setRecipeScope(presentation.scope)
                                        }
                                      >
                                        {presentation.name}
                                        {count > 0 ? (
                                          <Badge
                                            variant="secondary"
                                            className="ml-1 px-1.5 text-[10px]"
                                          >
                                            {count}
                                          </Badge>
                                        ) : null}
                                      </Button>
                                    )
                                  })}
                                </div>
                              </fieldset>
                            ) : null}

                            {activeRecipeScope !== null ? (
                              <div className="rounded-md border bg-muted/30 p-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-medium">
                                    Receta común
                                  </span>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setRecipeScope(null)}
                                  >
                                    Editar
                                  </Button>
                                </div>

                                {commonRecipeRows.length > 0 ? (
                                  <ul className="mt-1 flex flex-col gap-0.5 text-xs text-muted-foreground">
                                    {commonRecipeRows.map((row) => {
                                      const commonIngredient = ingredients.find(
                                        (item) =>
                                          item.id === row.ingredientId
                                      )

                                      return (
                                        <li key={row.key}>
                                          {commonIngredient?.name ?? "Insumo"} ·{" "}
                                          {row.quantity || "—"} {row.unit}
                                        </li>
                                      )
                                    })}
                                  </ul>
                                ) : (
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    Sin insumos comunes.
                                  </p>
                                )}
                              </div>
                            ) : null}

                            <RecipeRows
                              key={activeRecipeScope ?? "common"}
                              rows={
                                activeRecipeScope === null
                                  ? commonRecipeRows
                                  : scopedRecipeRows
                              }
                              ingredients={ingredients.filter(
                                (candidate) => candidate.id !== ingredient?.id
                              )}
                              onChange={(next) =>
                                setRecipeRowsForScope(activeRecipeScope, next)
                              }
                              disabled={pending}
                              allowEmpty={activeRecipeScope !== null}
                              presentationSelect
                              firstRowLabels
                              showHint={false}
                            />

                            {activeRecipeScope !== null &&
                            scopedRecipeRows.length === 0 ? (
                              <p className="text-xs text-muted-foreground">
                                Esta presentación usa solo la receta común.
                                Añade un insumo para reemplazarlo o sumar
                                consumo.
                              </p>
                            ) : null}
                          </>
                        )
                      ) : null}
                    </section>
                  </TabsContent>

                  {recipeEnabled ? (
                    <TabsContent value="notas" keepMounted>
                      <div className="flex flex-col gap-2">
                        <Label htmlFor="ingredient-recipe-notes">
                          Notas de la receta
                        </Label>
                        <Textarea
                          id="ingredient-recipe-notes"
                          name="notes"
                          value={ingredientNotes}
                          maxLength={2000}
                          onChange={(event) =>
                            setIngredientNotes(event.target.value)
                          }
                          placeholder="Ej. Conservar en refrigeración; revisar caducidad al recibir."
                          disabled={pending}
                        />
                        <p className="text-xs text-muted-foreground">
                          Notas internas del insumo.
                        </p>
                      </div>
                    </TabsContent>
                  ) : null}
                </Tabs>

                <p className="text-xs text-muted-foreground/80">
                  {isEdit
                    ? "SKU: " +
                      (ingredient?.sku ?? "—") +
                      ". Cambiar la categoría genera un SKU nuevo."
                    : "El SKU se genera automáticamente según la categoría (ej. FVE100)."}
                </p>
                {formError ? <FieldError>{formError}</FieldError> : null}
                {error ? <FieldError>{error}</FieldError> : null}
              </div>
            </div>
          </div>

          <DialogFooter className="mx-0 mb-0 shrink-0 rounded-none">
            {!isEdit ? (
              <ClearFieldsButton
                onClick={handleClear}
                disabled={pending}
                className="sm:mr-auto"
              />
            ) : null}
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? (
                <Loader2Icon className="animate-spin" />
              ) : (
                <SaveIcon />
              )}
              {isEdit ? "Guardar cambios" : "Crear insumo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
