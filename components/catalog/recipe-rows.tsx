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
import { restrictToVerticalAxis } from "@dnd-kit/modifiers"
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { GripVerticalIcon, PlusIcon, Trash2Icon } from "lucide-react"

import { InfoHint } from "@/components/info-hint"
import { Button } from "@/components/ui/button"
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
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  unitsOfDimension,
  type Ingredient,
  type Recipe,
} from "@/lib/catalog"
import { scrollAncestorToBottom } from "@/lib/scroll"
import { cn } from "cn"

export interface RecipeRow {
  key: string
  ingredientId: string
  quantity: string
  unit: string
  /** Presentación del insumo consumido. */
  presentationId: string | null
  /** `null` = común; id de presentación o `draft:<key>` en borradores. */
  variantId: string | null
  /** Nombre visible de la presentación (solo para mostrar). */
  variantName: string | null
  /** Origen del alcance: variante de artículo o presentación del insumo. */
  scopeKind: "variant" | "presentation" | null
  /** Id de la línea guardada, para los efectos de opciones. */
  recipeIngredientId?: string
  /**
   * Campos heredados del editor anterior. La fila compacta no los edita, pero
   * se conserva la etiqueta al guardar.
   */
  label: string
  /** El POS ofrece quitar este insumo («Sin …»). */
  isOptional: boolean
}

let counter = 0

export function nextRecipeRowKey(prefix = "recipe") {
  counter += 1
  return `${prefix}-${counter}`
}

export function emptyRecipeRow(): RecipeRow {
  return {
    key: nextRecipeRowKey(),
    ingredientId: "",
    quantity: "",
    unit: "",
    presentationId: null,
    variantId: null,
    variantName: null,
    scopeKind: null,
    label: "",
    isOptional: false,
  }
}

/** Filas iniciales al editar una receta existente. */
export function recipeRowsFrom(recipe: Recipe): RecipeRow[] {
  return recipe.ingredients.map((line) => ({
    key: nextRecipeRowKey("edit"),
    ingredientId: line.ingredient.id,
    quantity: line.quantity,
    unit: line.ingredient.displayUnit,
    presentationId: line.presentationId,
    variantId: line.variantId ?? line.scopePresentationId,
    variantName: line.variantName ?? line.scopePresentationName,
    scopeKind: line.variantId
      ? "variant"
      : line.scopePresentationId
        ? "presentation"
        : null,
    recipeIngredientId: line.id,
    label: line.label ?? "",
    isOptional: line.isOptional,
  }))
}

function recipeGridClass(
  showOptional: boolean,
  showPresentation: boolean
): string {
  if (showOptional && showPresentation) {
    return "grid-cols-[auto_minmax(0,1fr)_8rem_6rem_6rem_4.5rem_auto]"
  }

  if (showOptional) {
    return "grid-cols-[auto_minmax(0,1fr)_6rem_6rem_4.5rem_auto]"
  }

  if (showPresentation) {
    return "grid-cols-[auto_minmax(0,1fr)_8rem_6rem_6rem_auto]"
  }

  return "grid-cols-[auto_minmax(0,1fr)_6rem_6rem_auto]"
}

export function RecipeRows({
  rows,
  ingredients,
  onChange,
  disabled = false,
  allowEmpty = false,
  showOptional = false,
  presentationSelect = false,
  firstRowLabels = false,
  showHint = true,
}: {
  rows: RecipeRow[]
  ingredients: Ingredient[]
  onChange: (rows: RecipeRow[]) => void
  disabled?: boolean
  /** Permite dejar la lista vacía (una presentación puede no tener filas). */
  allowEmpty?: boolean
  /** Muestra el switch «Opcional» (solo productos vendibles). */
  showOptional?: boolean
  /** Muestra el select de presentación del insumo cuando tiene varias. */
  presentationSelect?: boolean
  /** Rotula los campos dentro de la primera fila en lugar de una cabecera. */
  firstRowLabels?: boolean
  /** Muestra la nota de ayuda al pie de la lista. */
  showHint?: boolean
}) {
  const showPresentationColumn =
    presentationSelect &&
    rows.some((row) => {
      const ingredient = ingredients.find((item) => item.id === row.ingredientId)

      return (
        (ingredient?.presentations?.filter(
          (presentation) => presentation.isActive
        ).length ?? 0) > 1
      )
    })
  const gridClass = recipeGridClass(showOptional, showPresentationColumn)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  /** Contenedor del botón de añadir; desde ahí se busca el scroll del diálogo. */
  const addRowRef = React.useRef<HTMLDivElement>(null)
  /** Nº de filas del render anterior, para detectar cuándo se añadió una. */
  const previousRowCount = React.useRef(rows.length)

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

  return (
    <div className="flex flex-col gap-2">
      {rows.length > 0 && !firstRowLabels ? (
        <div
          className={cn(
            "hidden gap-2 px-1 text-xs font-medium text-muted-foreground sm:grid",
            gridClass
          )}
        >
          <span className="w-5" aria-hidden />
          <span>Insumo</span>
          {showPresentationColumn ? <span>Presentación</span> : null}
          <span className="text-right">Cantidad</span>
          <span className="text-right">Unidad</span>
          {showOptional ? (
            <span className="flex items-center gap-1">
              Opcional
              <InfoHint text="Al activarlo, la comanda ofrecerá quitar este insumo del platillo con una opción «Sin»." />
            </span>
          ) : null}
          <span className="sr-only">Acciones</span>
        </div>
      ) : null}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis]}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={rows.map((row) => row.key)}
          strategy={verticalListSortingStrategy}
        >
          <div className="flex flex-col gap-2">
            {rows.map((row, index) => (
              <SortableRecipeRow
                key={row.key}
                row={row}
                index={index}
                rows={rows}
                ingredients={ingredients}
                onChange={onChange}
                disabled={disabled}
                canRemove={allowEmpty || rows.length > 1}
                showOptional={showOptional}
                showPresentation={showPresentationColumn}
                gridClass={gridClass}
                zeroGap={firstRowLabels}
                showFieldLabels={firstRowLabels && index === 0}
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
          disabled={disabled}
          onClick={() => onChange([...rows, emptyRecipeRow()])}
        >
          <PlusIcon />
          Añadir insumo
        </Button>
      </div>

      {showHint ? (
        <p className="text-xs text-muted-foreground">
          Arrastra con el asa para cambiar el orden. La cantidad se descuenta
          del inventario al vender el artículo.
        </p>
      ) : null}
    </div>
  )
}

function SortableRecipeRow({
  row,
  index,
  rows,
  ingredients,
  onChange,
  disabled,
  canRemove,
  showOptional,
  showPresentation,
  gridClass,
  zeroGap,
  showFieldLabels,
}: {
  row: RecipeRow
  index: number
  rows: RecipeRow[]
  ingredients: Ingredient[]
  onChange: (rows: RecipeRow[]) => void
  disabled: boolean
  /** La última fila no se puede borrar: la receta siempre conserva una. */
  canRemove: boolean
  showOptional: boolean
  /** Hay una columna de presentación en la tabla. */
  showPresentation: boolean
  /** Plantilla de columnas compartida con la cabecera. */
  gridClass: string
  /** Filas sin separación (inventario, con labels dentro de la fila). */
  zeroGap: boolean
  /** Rotula los campos de esta fila (solo la primera). */
  showFieldLabels: boolean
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

  const ingredient = ingredients.find(
    (candidate) => candidate.id === row.ingredientId
  )
  const units = ingredient ? unitsOfDimension(ingredient.baseUnit) : []
  const presentations = (ingredient?.presentations ?? []).filter(
    (presentation) => presentation.isActive
  )
  const defaultPresentationId =
    presentations.find((presentation) => presentation.isDefault)?.id ??
    presentations[0]?.id ??
    ""

  function update(changes: Partial<RecipeRow>) {
    onChange(
      rows.map((candidate) =>
        candidate.key === row.key ? { ...candidate, ...changes } : candidate
      )
    )
  }

  function changeIngredient(ingredientId: string) {
    const next = ingredients.find((candidate) => candidate.id === ingredientId)
    const nextPresentations = (next?.presentations ?? []).filter(
      (presentation) => presentation.isActive
    )

    // Cambiar de insumo invalida la etiqueta del anterior.
    update({
      ingredientId,
      unit: next?.displayUnit ?? "",
      presentationId:
        nextPresentations.find((presentation) => presentation.isDefault)?.id ??
        nextPresentations[0]?.id ??
        null,
      label: "",
      isOptional: false,
    })
  }

  const rowName =
    ingredient?.name ?? `Fila ${index + 1}`

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "grid items-center rounded-md",
        zeroGap ? "gap-0" : "gap-2",
        gridClass,
        isDragging && "relative z-10 opacity-70"
      )}
    >
      {showFieldLabels ? (
        <div
          className={cn(
            "col-span-full grid items-center",
            zeroGap ? "gap-0" : "gap-2",
            gridClass
          )}
        >
          <span aria-hidden className="size-8" />
          <span className="text-xs font-medium text-muted-foreground">
            Insumo
          </span>
          {showPresentation ? (
            <span className="text-xs font-medium text-muted-foreground">
              Presentación
            </span>
          ) : null}
          <span className="text-xs font-medium text-muted-foreground">
            Cantidad
          </span>
          <span className="text-xs font-medium text-muted-foreground">
            Unidad
          </span>
          {showOptional ? (
            <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
              Opcional
              <InfoHint text="Al activarlo, la comanda ofrecerá quitar este insumo del platillo con una opción «Sin»." />
            </span>
          ) : null}
          <span aria-hidden className="size-8" />
        </div>
      ) : null}

      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Reordenar ${rowName}`}
        className={cn(
          "cursor-grab touch-none text-muted-foreground active:cursor-grabbing",
          showFieldLabels && "self-end"
        )}
        disabled={disabled}
        {...attributes}
        {...listeners}
      >
        <GripVerticalIcon />
      </Button>

      <IngredientCombobox
        value={row.ingredientId}
        ingredients={ingredients}
        onChange={changeIngredient}
        disabled={disabled}
      />

      {showPresentation ? (
        presentations.length > 1 ? (
          <Select
            aria-label="Presentación del insumo"
            value={row.presentationId || defaultPresentationId}
            disabled={disabled || !ingredient}
            onValueChange={(value) =>
              update({ presentationId: value ?? null })
            }
            items={presentations.map((presentation) => ({
              value: presentation.id,
              label: presentation.name,
            }))}
          >
            <SelectTrigger
              className="w-full"
              aria-label="Presentación del insumo"
            >
              <SelectValue placeholder="Presentación" />
            </SelectTrigger>
            <SelectContent>
              {presentations.map((presentation) => (
                <SelectItem key={presentation.id} value={presentation.id}>
                  {presentation.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span aria-hidden />
        )
      ) : null}

      <Input
        aria-label="Cantidad"
        type="number"
        min="0.0001"
        step="any"
        placeholder="Cantidad"
        value={row.quantity}
        disabled={disabled || !ingredient}
        onChange={(event) => update({ quantity: event.target.value })}
      />

      <Select
        aria-label="Unidad"
        value={row.unit || "none"}
        disabled={disabled || !ingredient}
        onValueChange={(value) =>
          update({ unit: value === "none" ? "" : (value ?? "") })
        }
        items={[
          { value: "none", label: "Unidad" },
          ...units.map((unit) => ({ value: unit.code, label: unit.symbol })),
        ]}
      >
        <SelectTrigger className="w-full" aria-label="Unidad">
          <SelectValue placeholder="Unidad" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">Unidad</SelectItem>
          {units.map((unit) => (
            <SelectItem key={unit.code} value={unit.code}>
              {unit.symbol}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {showOptional ? (
        <Switch
          checked={row.isOptional}
          disabled={disabled || !row.ingredientId}
          onCheckedChange={(value) => update({ isOptional: value })}
          aria-label={`Hacer opcional ${rowName}`}
        />
      ) : null}

      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Quitar insumo"
        disabled={disabled || !canRemove}
        title={canRemove ? "Quitar insumo" : "La receta debe tener al menos un insumo"}
        className={cn(
          "text-destructive hover:bg-destructive/10 hover:text-destructive",
          showFieldLabels && "self-end"
        )}
        onClick={() =>
          onChange(rows.filter((candidate) => candidate.key !== row.key))
        }
      >
        <Trash2Icon />
      </Button>
    </div>
  )
}

interface IngredientOption {
  value: string
  label: string
}

interface IngredientGroup {
  /** Nombre de la categoría; es también la etiqueta del grupo. */
  value: string
  items: IngredientOption[]
}

/**
 * Insumos agrupados por categoría. Categorías e insumos se ordenan
 * alfabéticamente; los insumos sin categoría van en «Sin categoría».
 */
function groupIngredients(ingredients: Ingredient[]): IngredientGroup[] {
  const groups = new Map<string, IngredientOption[]>()

  for (const ingredient of ingredients) {
    const category = ingredient.category?.name.trim() || "Sin categoría"
    const items = groups.get(category) ?? []

    items.push({ value: ingredient.id, label: ingredient.name })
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

export function IngredientCombobox({
  value,
  ingredients,
  onChange,
  disabled,
  ariaLabel = "Insumo de la receta",
  placeholder = "Buscar insumo…",
}: {
  value: string
  ingredients: Ingredient[]
  onChange: (ingredientId: string) => void
  disabled: boolean
  ariaLabel?: string
  placeholder?: string
}) {
  const groups = React.useMemo(
    () => groupIngredients(ingredients),
    [ingredients]
  )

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
        aria-label={ariaLabel}
        placeholder={placeholder}
        disabled={disabled}
        showClear={Boolean(value)}
        className="w-full"
      />
      <ComboboxContent>
        <ComboboxEmpty>Sin insumos</ComboboxEmpty>
        <ComboboxList>
          {(group: IngredientGroup, index: number) => (
            <React.Fragment key={group.value}>
              {index > 0 ? <ComboboxSeparator /> : null}
              <ComboboxGroup items={group.items}>
                <ComboboxLabel>{group.value}</ComboboxLabel>
                <ComboboxCollection>
                  {(item: IngredientOption) => (
                    <ComboboxItem key={item.value} value={item}>
                      {item.label}
                    </ComboboxItem>
                  )}
                </ComboboxCollection>
              </ComboboxGroup>
            </React.Fragment>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
