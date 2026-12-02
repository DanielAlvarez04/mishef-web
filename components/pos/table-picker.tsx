"use client"

import * as React from "react"
import {
  ArmchairIcon,
  CheckIcon,
  Link2Icon,
} from "lucide-react"

import { SalonFloor } from "@/components/salon/salon-floor"
import { Button } from "@/components/ui/button"
import { jalapenoChipClass } from "@/lib/chips"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  groupTablesByZone,
  NO_ZONE_KEY,
  SALON_STATUS_CLASSES,
  SALON_STATUS_DOT,
  SALON_STATUS_SHORT,
  tableInteraction,
  tableStatus,
  type SalonZoneGroup,
} from "@/lib/salon"
import {
  type DiningTable,
  type DiningZone,
  type TablePickerView,
} from "@/lib/tables"
import { cn } from "cn"

export type TablePickerMode =
  | "select"
  | "change"
  | "merge"
  | "separate"
  | "browse"

/**
 * Selector visual de mesas.
 *
 * - `select`: abre una cuenta en una mesa libre.
 * - `change`: mueve la cuenta actual a otra mesa libre.
 * - `merge`: agrega mesas libres a la cuenta actual o une otra cuenta abierta.
 * - `separate`: quita mesas de la cuenta actual; las liberadas quedan libres.
 * - `browse`: abre la comanda de una mesa ocupada sin mover la cuenta actual.
 *
 * La vista (salón o tarjetas) viene de la configuración de la sucursal. En
 * teléfono siempre se usan tarjetas. Ambas vistas comparten el estado, la
 * selección y las reglas de interacción; solo cambia la presentación.
 */
export function TablePicker({
  open,
  onOpenChange,
  tables,
  zones,
  view,
  isPhone,
  mode,
  currentOrderId,
  currentTableIds,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  tables: DiningTable[]
  zones: DiningZone[]
  view: TablePickerView
  isPhone: boolean
  mode: TablePickerMode
  currentOrderId?: string | null
  currentTableIds?: string[]
  onConfirm: (tableIds: string[]) => void
}) {
  const [selected, setSelected] = React.useState<string[]>(() =>
    mode === "merge" || mode === "separate"
      ? [...(currentTableIds ?? [])]
      : []
  )
  const current = React.useMemo(
    () => new Set(currentTableIds ?? []),
    [currentTableIds]
  )
  const selectedSet = React.useMemo(() => new Set(selected), [selected])
  const hasNewSelection = selected.some((id) => !current.has(id))
  const hasRemovedSelection = selected.length < current.size

  const activeTables = React.useMemo(() => {
    const active = tables.filter((table) => table.isActive)

    return mode === "separate"
      ? active.filter((table) => current.has(table.id))
      : active
  }, [tables, mode, current])

  /** Completa zonas que falten a partir de la relación de cada mesa. */
  const allZones = React.useMemo(() => {
    const map = new Map(zones.map((zone) => [zone.id, zone]))

    for (const table of activeTables) {
      if (table.zone && !map.has(table.zone.id)) {
        map.set(table.zone.id, {
          id: table.zone.id,
          name: table.zone.name,
          sortOrder: Number.MAX_SAFE_INTEGER,
          canvasWidth: table.zone.canvasWidth,
          canvasHeight: table.zone.canvasHeight,
          isActive: true,
        })
      }
    }

    return [...map.values()].sort((a, b) => a.sortOrder - b.sortOrder)
  }, [zones, activeTables])

  const groups = React.useMemo(
    () => groupTablesByZone(allZones, activeTables),
    [allZones, activeTables]
  )

  const [activeZoneKey, setActiveZoneKey] = React.useState<string>(() => {
    const firstWithTables = groups.find((group) => group.tables.length > 0)

    return firstWithTables?.key ?? groups[0]?.key ?? NO_ZONE_KEY
  })

  const activeGroup =
    groups.find((group) => group.key === activeZoneKey) ?? groups[0] ?? null
  const effectiveView: TablePickerView = isPhone ? "CARDS" : view
  const visibleCardGroups = React.useMemo(() => {
    if (!isPhone) {
      return groups.filter((group) => group.tables.length > 0)
    }

    return groups.filter((group) => group.key === activeGroup?.key)
  }, [groups, isPhone, activeGroup])
  const selectedTable =
    tables.find((table) => table.id === selected[0]) ?? null
  const selectedOpensAccount =
    (mode === "select" || mode === "browse") &&
    selectedTable !== null &&
    (selectedTable.activeOrders.length > 0 ||
      (selectedTable.activeGroup?.orders.length ?? 0) > 0)

  function hasOpenAccount(table: DiningTable) {
    return (
      table.activeOrders.length > 0 ||
      (table.activeGroup?.orders.length ?? 0) > 0
    )
  }

  function isOccupied(table: DiningTable) {
    const status = tableStatus(table)

    return status === "OCCUPIED" || status === "PREPARING"
  }

  function isCurrent(table: DiningTable) {
    return current.has(table.id)
  }

  function toggle(table: DiningTable) {
    if (mode !== "merge" && isOccupied(table)) return

    if (mode === "select" || mode === "change") {
      setSelected([table.id])
      return
    }

    setSelected((previous) =>
      previous.includes(table.id)
        ? previous.filter((id) => id !== table.id)
        : [...previous, table.id]
    )
  }

  function chooseTable(table: DiningTable) {
    if (mode === "separate") {
      if (!isCurrent(table)) return

      setSelected((previous) =>
        previous.includes(table.id)
          ? previous.filter((id) => id !== table.id)
          : [...previous, table.id]
      )
      return
    }

    if (mode === "select") {
      if (!table.isActive) return
      if (isOccupied(table) && !hasOpenAccount(table)) return

      setSelected([table.id])
      return
    }

    if (mode === "browse") {
      if (!table.isActive || !hasOpenAccount(table)) return

      setSelected([table.id])
      return
    }

    if (isOccupied(table) && mode !== "merge" && !isCurrent(table)) return

    toggle(table)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0!",
          effectiveView === "SALON" ? "sm:max-w-3xl" : "sm:max-w-2xl"
        )}
      >
        <div className="scroll-fade-y no-scrollbar min-h-0 flex-1 overflow-y-auto p-6">
          <div className="flex flex-col gap-6">
            <DialogHeader>
              <DialogTitle>
                {mode === "select"
                  ? "Elegir mesa"
                  : mode === "change"
                    ? "Cambiar de mesa"
                    : mode === "browse"
                      ? "Abrir cuenta"
                      : mode === "separate"
                        ? "Separar mesas"
                        : "Juntar mesas"}
              </DialogTitle>
              <DialogDescription>
                {mode === "merge"
                  ? "Junta mesas para ocuparlas juntas. Cada mesa conserva su propia cuenta."
                  : mode === "separate"
                    ? "Quita las mesas que quieras liberar. El grupo se queda con las mesas seleccionadas."
                    : mode === "select"
                      ? "Elige una mesa libre para una cuenta nueva o una mesa ocupada para abrir su comanda."
                      : mode === "browse"
                        ? "Toca una mesa ocupada para abrir su comanda. Para mover esta cuenta, separa primero las mesas."
                        : "Solo puedes mover la cuenta a una mesa libre."}
              </DialogDescription>
            </DialogHeader>

            {activeTables.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                {mode === "separate"
                  ? "Esta cuenta no tiene mesas para separar."
                  : "No hay mesas configuradas. Créalas en Configuración → Salón."}
              </p>
            ) : effectiveView === "SALON" ? (
              <div className="flex flex-col gap-4">
                <ZoneChips
                  groups={groups}
                  activeKey={activeGroup?.key}
                  onSelect={setActiveZoneKey}
                />

                <SalonFloor
                  tables={activeGroup?.tables ?? []}
                  mode={mode}
                  canvas={
                    activeGroup
                      ? {
                          width: activeGroup.canvasWidth,
                          height: activeGroup.canvasHeight,
                        }
                      : undefined
                  }
                  currentOrderId={currentOrderId}
                  currentTableIds={currentTableIds}
                  selectedIds={selected}
                  showDetails={false}
                  onTableClick={chooseTable}
                />

                <TableStatusLegend />
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {isPhone ? (
                  <ZoneChips
                    groups={groups}
                    activeKey={activeGroup?.key}
                    onSelect={setActiveZoneKey}
                  />
                ) : null}

                {visibleCardGroups.length === 0 ? (
                  <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                    Esta zona no tiene mesas.
                  </p>
                ) : (
                  visibleCardGroups.map((group) => (
                    <section key={group.key} className="flex flex-col gap-2">
                      {isPhone ? null : (
                        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          {group.name}
                        </h3>
                      )}
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                        {group.tables.map((table) => {
                          const interaction = tableInteraction(table, {
                            mode,
                            current,
                            selected: selectedSet,
                            currentOrderId,
                          })

                          return (
                            <button
                              key={table.id}
                              type="button"
                              disabled={interaction.disabled}
                              onClick={() => chooseTable(table)}
                              title={interaction.title}
                              aria-label={interaction.title}
                              aria-pressed={interaction.selected}
                              className={cn(
                                "relative flex min-h-24 flex-col items-center justify-center gap-1 rounded-lg border px-2 pt-4 pb-2 text-center transition-colors",
                                "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                                "disabled:cursor-not-allowed disabled:opacity-50",
                                interaction.selected
                                  ? "border-primary bg-primary/10 ring-2 ring-primary/30"
                                  : interaction.showCurrent
                                    ? "border-primary/50 bg-primary/5 ring-1 ring-primary/30"
                                    : SALON_STATUS_CLASSES[interaction.status],
                                !interaction.selected &&
                                  !interaction.showCurrent &&
                                  interaction.status === "FREE" &&
                                  "enabled:hover:bg-secondary"
                              )}
                            >
                              <span className="absolute top-1 right-5 left-1.5 flex items-center gap-1">
                                <span
                                  aria-hidden="true"
                                  className={cn(
                                    "size-1.5 shrink-0 rounded-full",
                                    SALON_STATUS_DOT[interaction.status]
                                  )}
                                />
                                <span className="truncate text-[9px] leading-none font-medium">
                                  {SALON_STATUS_SHORT[interaction.status]}
                                </span>
                              </span>

                              {interaction.selected ? (
                                <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                                  <CheckIcon className="size-2.5" />
                                </span>
                              ) : table.activeGroup ? (
                                <span className="absolute top-1 right-1 flex items-center gap-0.5 text-primary">
                                  <Link2Icon className="size-3" />
                                  {interaction.groupPartners.length > 0 ? (
                                    <span className="text-[9px] leading-none font-semibold tabular-nums">
                                      +{interaction.groupPartners.length}
                                    </span>
                                  ) : null}
                                </span>
                              ) : mode === "merge" && interaction.occupied ? (
                                <span className="absolute top-1 right-1 text-muted-foreground">
                                  <Link2Icon className="size-3" />
                                </span>
                              ) : null}

                              <span className="max-w-full truncate px-1 text-lg leading-none font-semibold tabular-nums">
                                {table.number}
                              </span>

                              <span className="flex w-full items-center justify-between gap-1 text-[9px] leading-none text-muted-foreground">
                                <span className="flex items-center gap-0.5">
                                  <ArmchairIcon className="size-3" />
                                  {table.seats}
                                </span>
                                {interaction.showCurrent ? (
                                  <span className="text-[8px] font-semibold tracking-wide text-primary uppercase">
                                    Actual
                                  </span>
                                ) : null}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </section>
                  ))
                )}

                <TableStatusLegend />
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="mx-0 mb-0 shrink-0 rounded-none">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={
              selected.length === 0 ||
              (mode !== "merge" &&
                mode !== "separate" &&
                selected.length !== 1) ||
              (mode === "merge" && !hasNewSelection) ||
              (mode === "separate" && !hasRemovedSelection)
            }
            onClick={() => {
              onConfirm(
                mode === "merge" || mode === "separate"
                  ? selected
                  : selected.slice(0, 1)
              )
              onOpenChange(false)
            }}
          >
            {mode === "change"
              ? "Cambiar mesa"
              : mode === "merge"
                ? "Juntar mesas"
                : mode === "separate"
                  ? "Separar mesas"
                  : selectedOpensAccount
                    ? "Abrir cuenta"
                    : "Usar mesa"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ZoneChips({
  groups,
  activeKey,
  onSelect,
}: {
  groups: SalonZoneGroup[]
  activeKey?: string | null
  onSelect: (key: string) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {groups.map((group) => (
        <Button
          key={group.key}
          type="button"
          size="sm"
          variant="outline"
          className={jalapenoChipClass(group.key === activeKey)}
          aria-pressed={group.key === activeKey}
          onClick={() => onSelect(group.key)}
        >
          {group.name}
          <span className="rounded-full bg-background/70 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-foreground/70 dark:bg-background/30 dark:text-foreground/80">
            {group.tables.length}
          </span>
        </Button>
      ))}
    </div>
  )
}

const STATUS_LEGEND = [
  { status: "FREE", label: "Libre" },
  { status: "RESERVED", label: "Reservada" },
  { status: "OCCUPIED", label: "Ocupada" },
  { status: "PREPARING", label: "En preparación" },
] as const

function TableStatusLegend() {
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
      {STATUS_LEGEND.map((entry) => (
        <span key={entry.status} className="flex items-center gap-1.5">
          <span
            className={cn(
              "size-2 rounded-full",
              SALON_STATUS_DOT[entry.status]
            )}
          />
          {entry.label}
        </span>
      ))}
    </div>
  )
}
