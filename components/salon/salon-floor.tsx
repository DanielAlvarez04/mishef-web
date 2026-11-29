"use client"

import * as React from "react"
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import { ArmchairIcon, Link2Icon } from "lucide-react"

import { cn } from "cn"
import { tablePosition } from "@/lib/salon"
import { SALON_CANVAS, type DiningTable } from "@/lib/tables"

export type SalonTableMode = "select" | "change" | "merge" | "edit"

interface SalonFloorProps {
  tables: DiningTable[]
  mode: SalonTableMode
  currentOrderId?: string | null
  currentTableIds?: string[]
  selectedIds?: string[]
  onTableClick?: (table: DiningTable) => void
  /** Presente solo en el editor: guarda la nueva posición al soltar. */
  onMoveTable?: (tableId: string, posX: number, posY: number) => void
  className?: string
}

/**
 * Plano del salón.
 *
 * Las posiciones se guardan en un lienzo lógico de 1000 × 625 y se dibujan como
 * porcentajes, así el mismo plano funciona en el editor y en el POS.
 */
export function SalonFloor({
  tables,
  mode,
  currentOrderId,
  currentTableIds,
  selectedIds,
  onTableClick,
  onMoveTable,
  className,
}: SalonFloorProps) {
  const canvasRef = React.useRef<HTMLDivElement>(null)
  const lastDragAt = React.useRef(0)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  )
  const current = React.useMemo(
    () => new Set(currentTableIds ?? []),
    [currentTableIds]
  )
  const selected = React.useMemo(
    () => new Set(selectedIds ?? []),
    [selectedIds]
  )

  const editable = Boolean(onMoveTable)

  function handleDragEnd(event: DragEndEvent) {
    if (!onMoveTable) return

    lastDragAt.current = Date.now()

    const table = tables.find((entry) => entry.id === String(event.active.id))
    const rect = canvasRef.current?.getBoundingClientRect()

    if (!table || !rect || rect.width === 0) return

    const nextX =
      table.posX + (event.delta.x / rect.width) * SALON_CANVAS.width
    const nextY =
      table.posY + (event.delta.y / rect.height) * SALON_CANVAS.height

    const posX = Math.min(
      Math.max(0, Math.round(nextX)),
      SALON_CANVAS.width - table.width
    )
    const posY = Math.min(
      Math.max(0, Math.round(nextY)),
      SALON_CANVAS.height - table.height
    )

    if (posX !== table.posX || posY !== table.posY) {
      onMoveTable(table.id, posX, posY)
    }
  }

  const canvas = (
    <div
      ref={canvasRef}
      role="group"
      aria-label="Plano del salón"
      className={cn(
        "relative w-full overflow-hidden rounded-xl border bg-muted/20",
        editable && "select-none",
        className
      )}
      style={{ aspectRatio: `${SALON_CANVAS.width} / ${SALON_CANVAS.height}` }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          backgroundImage:
            "radial-gradient(circle, var(--border) 1px, transparent 1px)",
          backgroundSize: "5% 8%",
        }}
      />

      {tables.length === 0 ? (
        <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted-foreground">
          Esta zona no tiene mesas.
        </p>
      ) : null}

      {tables.map((table) => {
        const currentTable = current.has(table.id)
        const selectedTable = selected.has(table.id)
        const otherOrder =
          table.activeOrders.find((order) => order.id !== currentOrderId) ??
          null
        const occupied = Boolean(otherOrder)
        const canMerge = mode === "merge" && Boolean(otherOrder)

        const disabled =
          mode === "edit"
            ? false
            : currentTable || (occupied && !canMerge)

        const status =
          mode === "edit" && !table.isActive
            ? "Inactiva"
            : currentTable
              ? "Actual"
              : selectedTable
                ? "Elegida"
                : occupied
                  ? canMerge
                    ? "Unir cuenta"
                    : "Ocupada"
                  : "Libre"

        const content = (
          <>
            <span
              aria-hidden="true"
              className={cn(
                "absolute top-1 right-1 size-2 rounded-full",
                !table.isActive
                  ? "bg-muted-foreground/50"
                  : selectedTable
                    ? "bg-primary"
                    : currentTable
                      ? "bg-sky-500"
                      : occupied
                        ? "bg-amber-500"
                        : "bg-emerald-500"
              )}
            />

            <span className="w-full truncate px-1 text-[10px] leading-tight font-semibold sm:text-[11px]">
              {table.shape === "BAR" ? "Barra" : "Mesa"} {table.number}
            </span>

            <span className="flex items-center gap-0.5 text-[9px] leading-none text-muted-foreground">
              <ArmchairIcon className="size-2.5" />
              {table.seats}
            </span>

            <span
              className={cn(
                "flex max-w-full items-center gap-0.5 px-1 text-[9px] leading-tight font-medium",
                selectedTable
                  ? "text-primary"
                  : currentTable
                    ? "text-sky-600 dark:text-sky-400"
                    : occupied
                      ? "text-amber-700 dark:text-amber-400"
                      : "text-emerald-700 dark:text-emerald-400"
              )}
            >
              {canMerge ? <Link2Icon className="size-2.5 shrink-0" /> : null}
              <span className="truncate">{status}</span>
            </span>
          </>
        )

        const title = [
          `${table.shape === "BAR" ? "Barra" : "Mesa"} ${table.number}`,
          `${table.seats} asiento${table.seats === 1 ? "" : "s"}`,
          status,
          otherOrder?.customerName ?? null,
        ]
          .filter(Boolean)
          .join(" · ")

        return (
          <TableNode
            key={table.id}
            table={table}
            mode={mode}
            disabled={disabled}
            selected={selectedTable}
            current={currentTable}
            occupied={occupied}
            title={title}
            onClick={() => {
              if (Date.now() - lastDragAt.current < 250) return
              onTableClick?.(table)
            }}
            draggable={editable}
          >            {content}
          </TableNode>
        )
      })}
    </div>
  )

  if (!editable) return canvas

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      {canvas}
    </DndContext>
  )
}

function TableNode({
  table,
  mode,
  disabled,
  selected,
  current,
  occupied,
  title,
  onClick,
  draggable,
  children,
}: {
  table: DiningTable
  mode: SalonTableMode
  disabled: boolean
  selected: boolean
  current: boolean
  occupied: boolean
  title: string
  onClick: () => void
  draggable: boolean
  children: React.ReactNode
}) {
  const button = (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      aria-label={title}
      className={cn(
        "flex size-full flex-col items-center justify-center gap-0.5 overflow-hidden border text-center transition-colors",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        table.shape === "ROUND"
          ? "rounded-full"
          : table.shape === "BAR"
            ? "rounded-lg"
            : "rounded-xl",
        !table.isActive
          ? "border-dashed border-muted-foreground/40 bg-muted/50 opacity-70"
          : selected
            ? "border-primary bg-primary/15 ring-2 ring-primary/35"
            : current
              ? "border-sky-500/60 bg-sky-500/10"
              : occupied
                ? "border-amber-500/60 bg-amber-500/10 hover:bg-amber-500/15"
                : "border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/15",
        disabled && "cursor-not-allowed opacity-60",
        draggable && !disabled && "cursor-grab active:cursor-grabbing"
      )}
    >
      {children}
    </button>
  )

  if (!draggable) {
    return (
      <div className="absolute m-0" style={tablePosition(table)}>
        {button}
      </div>
    )
  }

  return (
    <DraggableNode table={table} mode={mode}>
      {button}
    </DraggableNode>
  )
}

function DraggableNode({
  table,
  mode,
  children,
}: {
  table: DiningTable
  mode: SalonTableMode
  children: React.ReactNode
}) {
  const { listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: table.id,
  })

  return (
    <div
      ref={setNodeRef}
      className="absolute touch-none"
      style={{
        ...tablePosition(table),
        transform: transform
          ? `translate3d(${transform.x}px, ${transform.y}px, 0)`
          : undefined,
        zIndex: isDragging ? 40 : mode === "edit" ? 1 : undefined,
      }}
      {...listeners}
    >
      {children}
    </div>
  )
}
