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
import { ArmchairIcon, Link2Icon, Maximize2Icon } from "lucide-react"

import { cn } from "cn"
import {
  chairPositions,
  SALON_STATUS_LABELS,
  SALON_SNAP,
  snapValue,
  tablePosition,
  tableStatus,
  type SalonTableStatus,
  type ZoneCanvas,
} from "@/lib/salon"
import { SALON_CANVAS, type DiningTable } from "@/lib/tables"

export type SalonTableMode =
  | "select"
  | "change"
  | "merge"
  | "separate"
  | "edit"
  | "browse"

interface SalonFloorProps {
  tables: DiningTable[]
  mode: SalonTableMode
  canvas?: ZoneCanvas
  currentOrderId?: string | null
  currentTableIds?: string[]
  selectedIds?: string[]
  /** En el POS se muestra solo el número; el editor conserva los detalles. */
  showDetails?: boolean
  onTableClick?: (table: DiningTable) => void
  /** Presente solo en el editor: guarda la nueva posición al soltar. */
  onMoveTable?: (tableId: string, posX: number, posY: number) => void
  /** Presente solo en el editor: permite redimensionar el área de la zona. */
  onResizeCanvas?: (width: number, height: number) => void
  className?: string
}

const SHAPE_CLASSES: Record<DiningTable["shape"], string> = {
  ROUND: "rounded-full",
  SQUARE: "rounded-[22%]",
  RECT: "rounded-[14%]",
  BAR: "rounded-[16%]",
}

const STATUS_CLASSES: Record<SalonTableStatus, string> = {
  FREE: "border-border bg-secondary text-secondary-foreground",
  RESERVED:
    "border-violet-500/60 bg-violet-500/15 text-violet-950 dark:text-violet-100",
  OCCUPIED:
    "border-amber-500/60 bg-amber-500/15 text-amber-950 dark:text-amber-100",
  PREPARING:
    "border-sky-500/60 bg-sky-500/15 text-sky-950 dark:text-sky-100",
}

const STATUS_DOT: Record<SalonTableStatus, string> = {
  FREE: "bg-muted-foreground/50",
  RESERVED: "bg-violet-500",
  OCCUPIED: "bg-amber-500",
  PREPARING: "bg-sky-500",
}

const STATUS_SHORT: Record<SalonTableStatus, string> = {
  FREE: "Libre",
  RESERVED: "Reservada",
  OCCUPIED: "Ocupada",
  PREPARING: "Cocina",
}

/**
 * Plano del salón.
 *
 * Las posiciones se guardan en el lienzo lógico de cada zona y se dibujan como
 * porcentajes, así el mismo plano funciona en el editor y en el POS.
 */
export function SalonFloor({
  tables,
  mode,
  canvas = SALON_CANVAS,
  currentOrderId,
  currentTableIds,
  selectedIds,
  showDetails = true,
  onTableClick,
  onMoveTable,
  onResizeCanvas,
  className,
}: SalonFloorProps) {
  const canvasRef = React.useRef<HTMLDivElement>(null)
  const lastDragAt = React.useRef(0)
  const resizeStart = React.useRef<{
    x: number
    y: number
    width: number
    height: number
    scaleX: number
    scaleY: number
  } | null>(null)
  const [previewCanvas, setPreviewCanvas] = React.useState<ZoneCanvas | null>(
    null
  )
  const previewRef = React.useRef<ZoneCanvas | null>(null)
  const activeCanvas = previewCanvas ?? canvas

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
      table.posX + (event.delta.x / rect.width) * activeCanvas.width
    const nextY =
      table.posY + (event.delta.y / rect.height) * activeCanvas.height

    const posX = Math.min(
      Math.max(0, snapValue(nextX)),
      activeCanvas.width - table.width
    )
    const posY = Math.min(
      Math.max(0, snapValue(nextY)),
      activeCanvas.height - table.height
    )

    if (posX !== table.posX || posY !== table.posY) {
      onMoveTable(table.id, posX, posY)
    }
  }

  function startResize(event: React.PointerEvent<HTMLButtonElement>) {
    if (!onResizeCanvas) return

    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return

    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    resizeStart.current = {
      x: event.clientX,
      y: event.clientY,
      width: activeCanvas.width,
      height: activeCanvas.height,
      scaleX: activeCanvas.width / rect.width,
      scaleY: activeCanvas.height / rect.height,
    }
  }

  function moveResize(event: React.PointerEvent<HTMLButtonElement>) {
    const start = resizeStart.current
    if (!start) return

    const width = Math.round(
      Math.min(
        2000,
        Math.max(400, start.width + (event.clientX - start.x) * start.scaleX)
      )
    )
    const height = Math.round(
      Math.min(
        1500,
        Math.max(240, start.height + (event.clientY - start.y) * start.scaleY)
      )
    )

    const next = { width, height }
    previewRef.current = next
    setPreviewCanvas(next)
  }

  function endResize(event: React.PointerEvent<HTMLButtonElement>) {
    const start = resizeStart.current
    const preview = previewRef.current
    resizeStart.current = null
    previewRef.current = null
    event.currentTarget.releasePointerCapture(event.pointerId)
    setPreviewCanvas(null)

    if (!start || !preview || !onResizeCanvas) {
      return
    }

    const { width, height } = preview

    if (width !== start.width || height !== start.height) {
      onResizeCanvas(width, height)
    }
  }

  const canvasElement = (
    <div
      ref={canvasRef}
      role="group"
      aria-label="Plano del salón"
      className={cn(
        "relative w-full overflow-hidden rounded-xl border bg-muted/20",
        editable && "select-none",
        className
      )}
      style={{
        aspectRatio: `${activeCanvas.width} / ${activeCanvas.height}`,
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          backgroundImage:
            "radial-gradient(circle, var(--border) 1px, transparent 1px)",
          backgroundSize: `${(SALON_SNAP / activeCanvas.width) * 100}% ${(SALON_SNAP / activeCanvas.height) * 100}%`,
        }}
      />

      {tables.length === 0 ? (
        <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted-foreground">
          Esta zona no tiene mesas.
        </p>
      ) : null}

      {tables.map((table) => {
        const status =
          mode === "edit" && !table.isActive ? null : tableStatus(table)
        const currentTable = current.has(table.id)
        const selectedTable = selected.has(table.id)
        const showCurrent =
          currentTable &&
          (mode === "merge" || mode === "separate"
            ? selectedTable
            : selected.size === 0)
        const otherOrder =
          table.activeOrders.find((order) => order.id !== currentOrderId) ??
          null
        const occupied =
          status === "OCCUPIED" || status === "PREPARING"
        const hasOpenAccount =
          table.activeOrders.length > 0 ||
          (table.activeGroup?.orders.length ?? 0) > 0
        const disabled =
          mode === "edit"
            ? false
            : mode === "separate" || mode === "merge"
              ? false
              : mode === "browse"
                ? !hasOpenAccount
                : mode === "select"
                  ? occupied && !hasOpenAccount
                  : occupied && !currentTable

        const fullStatus =
          mode === "edit" && !table.isActive
            ? "Inactiva"
            : status
              ? SALON_STATUS_LABELS[status]
              : "Libre"

        const title = [
          `${table.shape === "BAR" ? "Barra" : "Mesa"} ${table.number}`,
          `${table.seats} asiento${table.seats === 1 ? "" : "s"}`,
          fullStatus,
          showCurrent ? "Actual" : null,
          (mode === "select" || mode === "browse") &&
          occupied &&
          hasOpenAccount
            ? "Abre su cuenta"
            : null,
          table.activeGroup
            ? `Junto a ${table.activeGroup.tables
                .filter((row) => row.table.id !== table.id)
                .map((row) => `Mesa ${row.table.number}`)
                .join(", ")}`
            : null,
          otherOrder?.customerName ?? table.reservation?.customerName ?? null,
        ]
          .filter(Boolean)
          .join(" · ")

        return (
          <TableNode
            key={table.id}
            table={table}
            mode={mode}
            canvas={activeCanvas}
            disabled={disabled}
            selected={selectedTable}
            current={showCurrent}
            status={status}
            showDetails={showDetails}
            title={title}
            onClick={() => {
              if (Date.now() - lastDragAt.current < 250) return
              onTableClick?.(table)
            }}
            draggable={editable}
          />
        )
      })}

      {onResizeCanvas ? (
        <button
          type="button"
          aria-label="Redimensionar área de la zona"
          title="Redimensionar área de la zona"
          className="absolute right-1 bottom-1 z-50 flex size-7 cursor-nwse-resize touch-none items-center justify-center rounded-md border bg-background/90 text-muted-foreground shadow-sm backdrop-blur transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          onPointerDown={startResize}
          onPointerMove={moveResize}
          onPointerUp={endResize}
          onPointerCancel={endResize}
        >
          <Maximize2Icon className="size-3.5" />
        </button>
      ) : null}
    </div>
  )

  if (!editable) return canvasElement

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      {canvasElement}
    </DndContext>
  )
}

function TableNode({
  table,
  mode,
  canvas,
  disabled,
  selected,
  current,
  status,
  showDetails,
  title,
  onClick,
  draggable,
}: {
  table: DiningTable
  mode: SalonTableMode
  canvas: ZoneCanvas
  disabled: boolean
  selected: boolean
  current: boolean
  status: SalonTableStatus | null
  showDetails: boolean
  title: string
  onClick: () => void
  draggable: boolean
}) {
  const chairs = chairPositions(table.shape, table.seats, table.rotation)
  const innerStatus: SalonTableStatus = status ?? "FREE"

  const node = (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      aria-label={title}
      aria-pressed={mode === "edit" ? undefined : selected}
      className={cn(
        "relative size-full text-center transition-colors",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        disabled && "cursor-not-allowed",
        draggable && !disabled && "cursor-grab active:cursor-grabbing"
      )}
    >
      {chairs.map((chair, index) => (
        <span
          key={`${table.id}-chair-${index}`}
          aria-hidden="true"
          className={cn(
            "absolute size-1.5 -translate-x-1/2 -translate-y-1/2 bg-foreground/30 dark:bg-foreground/40",
            table.shape === "ROUND" ? "rounded-full" : "rounded-[2px]"
          )}
          style={{
            left: `${chair.left}%`,
            top: `${chair.top}%`,
          }}
        />
      ))}

      <span
        className={cn(
          "absolute inset-[14%] flex flex-col items-center justify-center gap-0.5 overflow-hidden border px-0.5",
          SHAPE_CLASSES[table.shape],
          !table.isActive
            ? "border-dashed border-muted-foreground/40 bg-muted/50 text-muted-foreground opacity-70"
            : STATUS_CLASSES[innerStatus],
          selected && "ring-2 ring-primary",
          current && !selected && "ring-2 ring-primary/45"
        )}
      >
        {showDetails ? (
          <>
            <span
              aria-hidden="true"
              className={cn(
                "absolute top-1 right-1 size-1.5 rounded-full",
                table.isActive
                  ? STATUS_DOT[innerStatus]
                  : "bg-muted-foreground/50"
              )}
            />

            <span className="w-full truncate px-0.5 text-[8px] leading-none font-semibold sm:text-[9px]">
              {table.shape === "BAR" ? "B" : "M"}
              {table.number}
            </span>

            <span className="flex max-w-full items-center gap-0.5 px-0.5 text-[7px] leading-none font-medium sm:text-[8px]">
              {mode === "merge" && innerStatus === "OCCUPIED" ? (
                <Link2Icon className="size-2 shrink-0" />
              ) : null}
              <span className="truncate">
                {!table.isActive ? "Inactiva" : STATUS_SHORT[innerStatus]}
              </span>
            </span>

            <span className="flex items-center gap-0.5 text-[6px] leading-none opacity-70">
              <ArmchairIcon className="size-2" />
              {table.seats}
            </span>
          </>
        ) : (
          <span className="w-full truncate px-0.5 text-[10px] leading-none font-semibold sm:text-xs">
            {table.number}
          </span>
        )}
      </span>
    </button>
  )

  if (!draggable) {
    return (
      <div className="absolute m-0" style={tablePosition(table, canvas)}>
        {node}
      </div>
    )
  }

  return (
    <DraggableNode table={table} canvas={canvas} mode={mode}>
      {node}
    </DraggableNode>
  )
}

function DraggableNode({
  table,
  canvas,
  mode,
  children,
}: {
  table: DiningTable
  canvas: ZoneCanvas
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
        ...tablePosition(table, canvas),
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
