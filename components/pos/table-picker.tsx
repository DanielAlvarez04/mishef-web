"use client"

import * as React from "react"
import { Link2Icon } from "lucide-react"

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
  SALON_STATUS_LABELS,
  tableStatus,
} from "@/lib/salon"
import {
  tableLabel,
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
 * teléfono siempre se usan tarjetas.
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
    if (mode === "separate") {
      return (
        groups.find((group) => group.tables.length > 0)?.key ??
        groups[0]?.key ??
        NO_ZONE_KEY
      )
    }

    return groups[0]?.key ?? NO_ZONE_KEY
  })

  const activeGroup =
    groups.find((group) => group.key === activeZoneKey) ?? groups[0] ?? null
  const effectiveView: TablePickerView = isPhone ? "CARDS" : view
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
                <div className="flex flex-wrap items-center gap-2">
                  {groups.map((group) => (
                    <Button
                      key={group.key}
                      type="button"
                      size="sm"
                      variant="outline"
                      className={jalapenoChipClass(
                        group.key === activeGroup?.key
                      )}
                      aria-pressed={group.key === activeGroup?.key}
                      onClick={() => setActiveZoneKey(group.key)}
                    >
                      {group.name}
                      <span className="rounded-full bg-background/70 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-foreground/70 dark:bg-background/30 dark:text-foreground/80">
                        {group.tables.length}
                      </span>
                    </Button>
                  ))}
                </div>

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

                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-muted-foreground/50" />
                    Libre
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-violet-500" />
                    Reservada
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-amber-500" />
                    Ocupada
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-sky-500" />
                    En preparación
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {groups
                  .filter((group) => group.tables.length > 0)
                  .map((group) => (
                  <section key={group.key} className="flex flex-col gap-2">
                    <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      {group.name}
                    </h3>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {group.tables.map((table) => {
                        const status = tableStatus(table)
                        const occupied =
                          status === "OCCUPIED" || status === "PREPARING"
                        const selectedTable = selected.includes(table.id)
                        const currentTable = isCurrent(table)
                        const showCurrent =
                          currentTable &&
                          (mode === "merge" || mode === "separate"
                            ? selectedTable
                            : selected.length === 0)
                        const title = [
                          tableLabel(table),
                          `${table.seats} asiento${table.seats === 1 ? "" : "s"}`,
                          SALON_STATUS_LABELS[status],
                          showCurrent ? "Actual" : null,
                          (mode === "select" || mode === "browse") &&
                          occupied &&
                          hasOpenAccount(table)
                            ? "Abre su cuenta"
                            : null,
                          table.activeGroup
                            ? `Junto a ${table.activeGroup.tables
                                .filter((row) => row.table.id !== table.id)
                                .map((row) => `Mesa ${row.table.number}`)
                                .join(", ")}`
                            : null,
                          table.reservation && !occupied
                            ? table.reservation.customerName
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")

                        return (
                          <button
                            key={table.id}
                            type="button"
                            disabled={
                              mode === "separate" || mode === "merge"
                                ? false
                                : mode === "browse"
                                  ? !hasOpenAccount(table)
                                  : mode === "select"
                                    ? occupied && !hasOpenAccount(table)
                                    : occupied && !currentTable
                            }
                            onClick={() => chooseTable(table)}
                            title={title}
                            aria-label={title}
                            aria-pressed={
                              mode === "select" || mode === "change"
                                ? undefined
                                : selectedTable
                            }
                            className={cn(
                              "relative flex min-h-20 items-center justify-center rounded-lg border p-2.5 transition-colors",
                              "disabled:cursor-not-allowed",
                              selectedTable
                                ? "border-primary bg-primary/10 ring-2 ring-primary/30"
                                : showCurrent
                                  ? "border-primary/50 bg-primary/5 ring-1 ring-primary/30"
                                  : status === "RESERVED"
                                    ? "border-violet-500/50 bg-violet-500/10"
                                    : status === "PREPARING"
                                      ? "border-sky-500/50 bg-sky-500/10"
                                      : status === "OCCUPIED"
                                        ? "border-amber-500/50 bg-amber-500/10"
                                        : "border-border bg-secondary/60 hover:bg-secondary"
                            )}
                          >
                            <span className="text-lg font-semibold tabular-nums">
                              {table.number}
                            </span>

                            {table.activeGroup ? (
                              <Link2Icon className="absolute top-1.5 left-1.5 size-3 text-primary" />
                            ) : null}
                            {occupied && mode === "merge" && !showCurrent ? (
                              <Link2Icon className="absolute top-1.5 right-1.5 size-3 text-muted-foreground" />
                            ) : null}
                          </button>
                        )
                      })}
                    </div>
                  </section>
                ))}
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
