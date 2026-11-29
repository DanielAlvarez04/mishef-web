"use client"

import * as React from "react"
import { ArmchairIcon, Link2Icon, UsersIcon } from "lucide-react"

import { SalonFloor } from "@/components/salon/salon-floor"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { groupTablesByZone, NO_ZONE_KEY } from "@/lib/salon"
import {
  tableLabel,
  type DiningTable,
  type DiningZone,
  type TablePickerView,
} from "@/lib/tables"
import { cn } from "cn"

export type TablePickerMode = "select" | "change" | "merge"

/**
 * Selector visual de mesas.
 *
 * - `select`: abre una cuenta en una mesa libre.
 * - `change`: mueve la cuenta actual a otra mesa libre.
 * - `merge`: agrega mesas libres a la cuenta actual o une otra cuenta abierta.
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
  onMergeOrder,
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
  onMergeOrder?: (orderId: string) => void
}) {
  const [selected, setSelected] = React.useState<string[]>(() =>
    mode === "merge" ? [...(currentTableIds ?? [])] : []
  )
  const current = React.useMemo(
    () => new Set(currentTableIds ?? []),
    [currentTableIds]
  )
  const hasNewSelection = selected.some((id) => !current.has(id))

  const activeTables = React.useMemo(
    () => tables.filter((table) => table.isActive),
    [tables]
  )

  /** Completa zonas que falten a partir de la relación de cada mesa. */
  const allZones = React.useMemo(() => {
    const map = new Map(zones.map((zone) => [zone.id, zone]))

    for (const table of activeTables) {
      if (table.zone && !map.has(table.zone.id)) {
        map.set(table.zone.id, {
          id: table.zone.id,
          name: table.zone.name,
          sortOrder: Number.MAX_SAFE_INTEGER,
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

  const [activeZoneKey, setActiveZoneKey] = React.useState<string>(
    () => groups[0]?.key ?? NO_ZONE_KEY
  )

  const activeGroup =
    groups.find((group) => group.key === activeZoneKey) ?? groups[0] ?? null
  const effectiveView: TablePickerView = isPhone ? "CARDS" : view

  function isOccupied(table: DiningTable) {
    return table.activeOrders.some((order) => order.id !== currentOrderId)
  }

  function isCurrent(table: DiningTable) {
    return current.has(table.id)
  }

  function otherOrder(table: DiningTable) {
    return (
      table.activeOrders.find((order) => order.id !== currentOrderId) ?? null
    )
  }

  function toggle(table: DiningTable) {
    if (isOccupied(table)) return

    if (mode === "select" || mode === "change") {
      setSelected([table.id])
      return
    }

    setSelected((previous) =>
      isCurrent(table)
        ? previous
        : previous.includes(table.id)
          ? previous.filter((id) => id !== table.id)
          : [...previous, table.id]
    )
  }

  function chooseTable(table: DiningTable) {
    if (isCurrent(table)) return

    if (isOccupied(table)) {
      if (mode === "merge") {
        const target = otherOrder(table)
        if (target) onMergeOrder?.(target.id)
      }
      return
    }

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
                    : "Juntar mesas"}
              </DialogTitle>
              <DialogDescription>
                {mode === "merge"
                  ? "Agrega mesas libres a esta cuenta o une otra cuenta abierta."
                  : "Las mesas ocupadas no se pueden elegir para una cuenta nueva."}
              </DialogDescription>
            </DialogHeader>

            {activeTables.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                No hay mesas configuradas. Créalas en Configuración → Salón.
              </p>
            ) : effectiveView === "SALON" ? (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  {groups.map((group) => (
                    <Button
                      key={group.key}
                      type="button"
                      size="sm"
                      variant={
                        group.key === activeGroup?.key ? "default" : "outline"
                      }
                      aria-pressed={group.key === activeGroup?.key}
                      onClick={() => setActiveZoneKey(group.key)}
                    >
                      {group.name}
                      <Badge
                        variant={
                          group.key === activeGroup?.key
                            ? "secondary"
                            : "outline"
                        }
                      >
                        {group.tables.length}
                      </Badge>
                    </Button>
                  ))}
                </div>

                <SalonFloor
                  tables={activeGroup?.tables ?? []}
                  mode={mode}
                  currentOrderId={currentOrderId}
                  currentTableIds={currentTableIds}
                  selectedIds={selected}
                  onTableClick={chooseTable}
                />

                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    Libre
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-amber-500" />
                    Ocupada
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-sky-500" />
                    Actual
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-primary" />
                    Elegida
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
                        const occupied = isOccupied(table)
                        const selectedTable = selected.includes(table.id)
                        const currentTable = isCurrent(table)
                        const mergeTarget = otherOrder(table)

                        return (
                          <button
                            key={table.id}
                            type="button"
                            disabled={
                              currentTable ||
                              (occupied && !(mode === "merge" && mergeTarget))
                            }
                            onClick={() => chooseTable(table)}
                            className={cn(
                              "flex min-h-20 flex-col items-start gap-1 rounded-lg border p-2.5 text-left transition-colors",
                              "disabled:cursor-not-allowed",
                              selectedTable
                                ? "border-primary bg-primary/10 ring-2 ring-primary/30"
                                : currentTable
                                  ? "border-sky-500/40 bg-sky-500/10"
                                  : occupied
                                    ? "border-amber-500/40 bg-amber-500/10 opacity-80"
                                    : "border-border bg-card hover:bg-muted/50"
                            )}
                          >
                            <span className="flex w-full items-center justify-between gap-1">
                              <span className="truncate font-semibold">
                                {tableLabel(table)}
                              </span>
                              <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                <UsersIcon className="size-3" />
                                {table.seats}
                              </span>
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              {currentTable
                                ? "Actual"
                                : occupied
                                  ? mode === "merge" && mergeTarget
                                    ? "Unir cuenta"
                                    : "Ocupada"
                                  : "Libre"}
                            </span>
                            {occupied && mode === "merge" && mergeTarget ? (
                              <Badge variant="outline" className="mt-1">
                                <Link2Icon />
                                Cuenta abierta
                              </Badge>
                            ) : null}
                            {currentTable && current.size > 1 ? (
                              <Badge variant="outline" className="mt-1">
                                <ArmchairIcon />
                                Juntada
                              </Badge>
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
              (mode !== "merge" && selected.length !== 1) ||
              (mode === "merge" && !hasNewSelection)
            }
            onClick={() => {
              onConfirm(mode === "merge" ? selected : selected.slice(0, 1))
              onOpenChange(false)
            }}
          >
            {mode === "change"
              ? "Cambiar mesa"
              : mode === "merge"
                ? "Juntar seleccionadas"
                : "Usar mesa"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
