"use client"

import * as React from "react"
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import {
  GripVerticalIcon,
  ImageIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { EntityImage } from "@/components/ui/entity-image"
import { primaryChipClass } from "@/lib/chips"
import { scrollAncestorToBottom } from "@/lib/scroll"
import { PRESENTATION_PRESETS } from "@/lib/catalog"
import type { ImageAssets } from "@/lib/images"
import { IMAGE_ACCEPT, validateImageFile } from "@/lib/uploads"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import { InfoHint } from "@/components/info-hint"
import { Input } from "@/components/ui/input"
import { cn } from "cn"

export type PresentationMode = "size" | "variant"

export interface PresentationRow {
  key: string
  name: string
  /** Precio propio; vacío = usa el de la presentación principal. */
  price: string
  /** Costo manual propio; vacío = hereda el del artículo. */
  cost: string
  /** Costo sugerido mostrado cuando el campo está vacío. */
  costPlaceholder?: string
  /** Multiplicador de consumo de la receta (tamaño). */
  recipeFactor: string
  /** Factor sugerido cuando el campo se deja vacío. */
  recipeFactorPlaceholder?: string
  isPrimary: boolean
  /** El nombre sigue al del artículo hasta que se edita a mano. */
  linkedName: boolean
  /** Id de la presentación ya guardada; ausente en borradores nuevos. */
  variantId?: string
  /** Imagen propia ya guardada (null = usa la imagen base del artículo). */
  imageKey: string | null
  imageUrl: string | null
  /** Variantes optimizadas de la imagen propia. */
  imageVariants: ImageAssets | null
  /** Archivo elegido en esta sesión; se sube al guardar. */
  imageFile: File | null
  /** Preview local del archivo pendiente. */
  imagePreviewUrl: string | null
}

let presentationCounter = 0

export function nextPresentationKey() {
  presentationCounter += 1
  return `presentation-${presentationCounter}`
}

export function createPresentationRow(
  overrides: Partial<PresentationRow> = {}
): PresentationRow {
  return {
    key: nextPresentationKey(),
    name: "",
    price: "",
    cost: "",
    recipeFactor: "1",
    isPrimary: false,
    linkedName: false,
    imageKey: null,
    imageUrl: null,
    imageVariants: null,
    imageFile: null,
    imagePreviewUrl: null,
    ...overrides,
  }
}

/** Filas del modo Tamaño: Chico / Regular / Grande. */
export function sizePresentationRows(): PresentationRow[] {
  return PRESENTATION_PRESETS.map((preset) =>
    createPresentationRow({
      name: preset.name,
      recipeFactor: "",
      recipeFactorPlaceholder: preset.recipeFactor,
      isPrimary: preset.name === "Regular",
    })
  )
}

/**
 * Filas iniciales al encender el switch: la del artículo (principal) y una
 * adicional vacía, que al guardar toma el nombre y el precio sugeridos.
 */
export function defaultPresentationRows(articleName: string): PresentationRow[] {
  return [
    createPresentationRow({
      name: articleName,
      isPrimary: true,
      linkedName: true,
    }),
    createPresentationRow(),
  ]
}

export function PresentationRows({
  rows,
  onChange,
  articleName,
  articlePrice,
  onArticlePriceChange,
  articleManualCost,
  onArticleManualCostChange,
  recipeCosts,
  costLocked = false,
  mode,
  onModeChange,
  showRecipeFactor,
  fallbackImageUrl,
  disabled = false,
}: {
  rows: PresentationRow[]
  onChange: (rows: PresentationRow[]) => void
  articleName: string
  /** Precio del artículo, que es el de la presentación principal. */
  articlePrice: string
  onArticlePriceChange: (value: string) => void
  /** Costo del artículo, que es el de la presentación principal. */
  articleManualCost: string
  onArticleManualCostChange: (value: string) => void
  /** Costo real de la receta por fila; solo aplica con `costLocked`. */
  recipeCosts: Record<string, string | null>
  /** La receta está activa y el costo manual se ignora. */
  costLocked?: boolean
  mode: PresentationMode
  onModeChange: (mode: PresentationMode) => void
  /** El switch de receta está activo: muestra el factor editable. */
  showRecipeFactor: boolean
  /** Imagen base del artículo, usada cuando la presentación no tiene una. */
  fallbackImageUrl: string | null
  disabled?: boolean
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  /** Contenedor del botón de añadir; desde ahí se busca el scroll del diálogo. */
  const addRowRef = React.useRef<HTMLDivElement>(null)
  /** Nº de filas del render anterior, para detectar cuándo se añadió una. */
  const previousRowCount = React.useRef(rows.length)
  /** Filas actuales para liberar las previews al desmontar el diálogo. */
  const rowsRef = React.useRef(rows)

  React.useEffect(() => {
    rowsRef.current = rows
  }, [rows])

  React.useEffect(() => {
    return () => {
      for (const row of rowsRef.current) {
        if (row.imagePreviewUrl) URL.revokeObjectURL(row.imagePreviewUrl)
      }
    }
  }, [])

  // El diálogo tiene scroll propio: al añadir una fila se baja hasta el final
  // del contenedor para que la fila nueva y el footer queden siempre visibles,
  // sin que el usuario tenga que hacer scroll a mano.
  React.useEffect(() => {
    const added = rows.length > previousRowCount.current
    previousRowCount.current = rows.length

    if (added) scrollAncestorToBottom(addRowRef.current)
  }, [rows.length])

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event

    if (!over || active.id === over.id) return

    const from = rows.findIndex((row) => row.key === active.id)
    const to = rows.findIndex((row) => row.key === over.id)

    if (from < 0 || to < 0) return

    const next = [...rows]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    onChange(next)
  }

  function remove(key: string) {
    const target = rows.find((row) => row.key === key)

    if (target?.imagePreviewUrl) {
      URL.revokeObjectURL(target.imagePreviewUrl)
    }

    const next = rows.filter((row) => row.key !== key)

    if (next.length > 0 && !next.some((row) => row.isPrimary)) {
      const promoted = next[0]

      if (promoted.price.trim()) {
        onArticlePriceChange(promoted.price.trim())
      }

      if (!costLocked && promoted.cost.trim()) {
        onArticleManualCostChange(promoted.cost.trim())
      }

      next[0] = {
        ...promoted,
        isPrimary: true,
        price: "",
        ...(costLocked ? {} : { cost: "" }),
      }
    }

    onChange(next)
  }

  const showFactor = mode === "size" && showRecipeFactor

  return (
    <div className="flex flex-col gap-2">
      <fieldset className="min-w-0 rounded-lg border border-dashed px-2 pt-1 pb-2">
        <legend className="px-1 text-[10px] font-medium text-muted-foreground">
          Tipo de presentación
        </legend>
        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={mode === "variant"}
            disabled={disabled}
            className={cn(
              "h-6 gap-1 px-2 text-[11px]",
              primaryChipClass(mode === "variant")
            )}
            onClick={() => onModeChange("variant")}
          >
            Variante
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={mode === "size"}
            disabled={disabled}
            className={cn(
              "h-6 gap-1 px-2 text-[11px]",
              primaryChipClass(mode === "size")
            )}
            onClick={() => onModeChange("size")}
          >
            Tamaño
          </Button>
        </div>
      </fieldset>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={rows.map((row) => row.key)}
          strategy={rectSortingStrategy}
        >
          <div
            data-presentation-grid
            className="grid grid-cols-2 gap-2 sm:flex sm:flex-col sm:gap-2"
          >
            {rows.map((row, index) => (
              <SortablePresentationRow
                key={row.key}
                row={row}
                index={index}
                rows={rows}
                articleName={articleName}
                articlePrice={articlePrice}
                onArticlePriceChange={onArticlePriceChange}
                articleManualCost={articleManualCost}
                onArticleManualCostChange={onArticleManualCostChange}
                recipeCost={recipeCosts[row.key] ?? null}
                costLocked={costLocked}
                showLabels={index === 0}
                onChange={onChange}
                onRemove={remove}
                showFactor={showFactor}
                fallbackImageUrl={fallbackImageUrl}
                disabled={disabled}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <div ref={addRowRef} className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full sm:w-auto"
          disabled={disabled}
          onClick={() => onChange([...rows, createPresentationRow()])}
        >
          <PlusIcon />
          Añadir presentación
        </Button>
        <InfoHint
          text={
            "Arrastra con el asa para cambiar el orden: así se mostrarán en el menú. " +
            "La imagen de cada presentación es opcional: si no tiene, se usa la imagen del artículo. " +
            "Si cambias o quitas la imagen del artículo, la principal conserva la anterior."
          }
        />
      </div>
    </div>
  )
}

/** Miniatura de la imagen propia de una presentación. */
function PresentationImageButton({
  row,
  fallbackUrl,
  disabled,
  full = false,
  removePlacement = "top-right",
  onSelect,
  onRemove,
}: {
  row: PresentationRow
  fallbackUrl: string | null
  disabled: boolean
  /** Ocupa todo el ancho de la card (modo tarjetas). */
  full?: boolean
  /** En tarjetas, la ✕ va abajo para no chocar con el radio de principal. */
  removePlacement?: "top-right" | "bottom-right"
  onSelect: (file: File) => void
  onRemove: () => void
}) {
  const inputRef = React.useRef<HTMLInputElement>(null)
  const ownUrl = row.imagePreviewUrl ?? row.imageUrl
  const src = ownUrl ?? fallbackUrl
  const inherited = !ownUrl && Boolean(src)
  const hasOwn = Boolean(ownUrl)
  const label = row.name.trim() || "esta presentación"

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
    <div className={cn("relative", full ? "size-full" : "size-9 shrink-0")}>
      <button
        type="button"
        disabled={disabled}
        aria-label={`${hasOwn ? "Reemplazar" : "Agregar"} imagen de ${label}`}
        title={`${hasOwn ? "Reemplazar" : "Agregar"} imagen de ${label}`}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "relative flex items-center justify-center overflow-hidden bg-muted transition-colors hover:border-primary/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
          full
            ? "size-full"
            : "size-9 rounded-md border",
          inherited && "border-dashed",
          disabled && "cursor-not-allowed opacity-60"
        )}
      >
        {src ? (
          <EntityImage
            src={src}
            assets={ownUrl ? row.imageVariants : null}
            alt=""
            sizes={full ? "(max-width: 640px) 50vw, 240px" : "36px"}
            className={cn(
              "size-full object-cover",
              inherited && "opacity-70"
            )}
          />
        ) : (
          <ImageIcon className={cn(full ? "size-7" : "size-4", "text-muted-foreground")} />
        )}
        {inherited ? (
          <span className="absolute inset-x-0 bottom-0 bg-background/85 text-center text-[8px] font-medium text-muted-foreground">
            Base
          </span>
        ) : null}
      </button>

      {hasOwn ? (
        <button
          type="button"
          disabled={disabled}
          aria-label={`Quitar imagen de ${label}`}
          title={`Quitar imagen de ${label}`}
          onClick={onRemove}
          className={cn(
            "absolute flex size-4 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
            removePlacement === "bottom-right"
              ? "right-1 bottom-1"
              : "-top-1 -right-1"
          )}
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

function SortablePresentationRow({
  row,
  index,
  rows,
  articleName,
  articlePrice,
  onArticlePriceChange,
  articleManualCost,
  onArticleManualCostChange,
  recipeCost,
  costLocked,
  showLabels,
  onChange,
  onRemove,
  showFactor,
  fallbackImageUrl,
  disabled,
}: {
  row: PresentationRow
  index: number
  rows: PresentationRow[]
  articleName: string
  articlePrice: string
  onArticlePriceChange: (value: string) => void
  articleManualCost: string
  onArticleManualCostChange: (value: string) => void
  recipeCost: string | null
  costLocked: boolean
  showLabels: boolean
  onChange: (rows: PresentationRow[]) => void
  onRemove: (key: string) => void
  showFactor: boolean
  fallbackImageUrl: string | null
  disabled: boolean
}) {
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

  function update(changes: Partial<PresentationRow>) {
    onChange(
      rows.map((candidate) =>
        candidate.key === row.key ? { ...candidate, ...changes } : candidate
      )
    )
  }

  function selectImage(file: File) {
    if (row.imagePreviewUrl) URL.revokeObjectURL(row.imagePreviewUrl)

    update({
      imageFile: file,
      imagePreviewUrl: URL.createObjectURL(file),
      imageVariants: null,
    })
  }

  function removeImage() {
    if (row.imagePreviewUrl) URL.revokeObjectURL(row.imagePreviewUrl)

    update({
      imageFile: null,
      imagePreviewUrl: null,
      imageVariants: null,
      imageKey: null,
      imageUrl: null,
    })
  }

  const suggestedName = `${articleName.trim() || "Artículo"} #${index + 1}`
  const suggestedPrice = articlePrice.trim() || "0.00"

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "relative flex min-w-0 flex-col overflow-hidden rounded-lg border bg-card sm:flex-row sm:items-start sm:gap-2 sm:rounded-none sm:border-0",
        isDragging && "z-10 opacity-70"
      )}
    >
      <div className="absolute top-1 left-1 z-10 sm:static sm:flex sm:shrink-0 sm:flex-col sm:gap-1">
        {showLabels ? (
          <span className="hidden h-[15px] sm:block" aria-hidden="true" />
        ) : null}
        <Button
          type="button"
          variant="secondary"
          size="icon-sm"
          aria-label={`Reordenar ${row.name.trim() || suggestedName}`}
          className="size-7 cursor-grab touch-none bg-background/85 shadow-sm backdrop-blur active:cursor-grabbing sm:size-8 sm:bg-transparent sm:shadow-none sm:backdrop-blur-none"
          disabled={disabled}
          {...attributes}
          {...listeners}
        >
          <GripVerticalIcon />
        </Button>
      </div>

      <div className="shrink-0 sm:flex sm:flex-col sm:gap-1">
        {showLabels ? (
          <span className="hidden h-[15px] sm:block" aria-hidden="true" />
        ) : null}
        <div className="relative aspect-[4/3] w-full bg-muted sm:aspect-auto sm:size-8 sm:overflow-hidden sm:rounded-md">
          <PresentationImageButton
            row={row}
            fallbackUrl={fallbackImageUrl}
            disabled={disabled}
            full
            removePlacement="bottom-right"
            onSelect={selectImage}
            onRemove={removeImage}
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-2 sm:flex-row sm:items-end sm:gap-2 sm:p-0">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {showLabels ? (
            <span className="text-[10px] font-medium text-muted-foreground">
              Nombre
            </span>
          ) : null}
          <Input
            aria-label="Nombre de la presentación"
            value={row.name}
            maxLength={80}
            placeholder={suggestedName}
            disabled={disabled}
            className="h-8 min-w-0"
            onChange={(event) =>
              update({ name: event.target.value, linkedName: false })
            }
          />
        </div>

        <div
          className={cn(
            "grid gap-1.5 sm:flex sm:items-end sm:gap-2",
            showFactor ? "grid-cols-2" : "grid-cols-1"
          )}
        >
          {showFactor ? (
            <div className="flex flex-col gap-1">
              {showLabels ? (
                <span className="text-[10px] font-medium text-muted-foreground">
                  Factor
                </span>
              ) : null}
              <Input
                aria-label={`Factor de ${row.name.trim() || suggestedName}`}
                type="number"
                min="0.1"
                step="0.01"
                value={row.recipeFactor}
                placeholder={row.recipeFactorPlaceholder ?? "1"}
                disabled={disabled}
                title="Multiplicador de consumo de la receta"
                className="h-8 sm:w-20"
                onChange={(event) =>
                  update({ recipeFactor: event.target.value })
                }
              />
            </div>
          ) : null}

          <div className="flex flex-col gap-1">
            {showLabels ? (
              <span className="text-[10px] font-medium text-muted-foreground">
                Precio
              </span>
            ) : null}
            <InputGroup className="h-8 sm:w-28">
              <InputGroupAddon align="inline-start">
                <InputGroupText>$</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                aria-label="Precio de la presentación"
                type="number"
                min="0"
                step="0.01"
                value={row.isPrimary ? articlePrice : row.price}
                placeholder={suggestedPrice}
                disabled={disabled}
                onChange={(event) =>
                  row.isPrimary
                    ? onArticlePriceChange(event.target.value)
                    : update({ price: event.target.value })
                }
              />
            </InputGroup>
          </div>

          <div className="flex flex-col gap-1">
            {showLabels ? (
              <span className="text-[10px] font-medium text-muted-foreground">
                Costo
              </span>
            ) : null}
            <InputGroup className="h-8 sm:w-28">
              <InputGroupAddon align="inline-start">
                <InputGroupText>$</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                aria-label="Costo de la presentación"
                type="number"
                min="0"
                step="0.01"
                value={
                  costLocked
                    ? (recipeCost ?? "")
                    : row.isPrimary
                      ? articleManualCost
                      : row.cost
                }
                placeholder={
                  costLocked
                    ? "Se calcula desde la receta"
                    : (row.costPlaceholder ||
                        articleManualCost ||
                        "0.00")
                }
                disabled={disabled || costLocked}
                title={
                  costLocked
                    ? "Costo real de la receta; el costo manual se ignora"
                    : "Costo manual de la presentación"
                }
                onChange={(event) =>
                  row.isPrimary
                    ? onArticleManualCostChange(event.target.value)
                    : update({ cost: event.target.value })
                }
              />
            </InputGroup>
          </div>
        </div>

        <div className="mt-auto flex items-center justify-between gap-1 sm:mt-0 sm:ml-auto">
          <span
            className={cn(
              "truncate rounded-full px-1.5 py-0.5 text-[10px] font-medium sm:hidden",
              row.isPrimary
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground"
            )}
          >
            {row.isPrimary ? "Principal" : `#${index + 1}`}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Quitar presentación"
            className="-mr-1 -mb-1 text-destructive hover:bg-destructive/10 hover:text-destructive sm:mr-0 sm:mb-0"
            disabled={disabled || rows.length <= 1}
            onClick={() => onRemove(row.key)}
          >
            <Trash2Icon />
          </Button>
        </div>
      </div>
    </div>
  )
}
