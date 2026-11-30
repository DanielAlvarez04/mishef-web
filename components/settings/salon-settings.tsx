"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  CalendarIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CircleIcon,
  Loader2Icon,
  MoveHorizontalIcon,
  PencilIcon,
  PlusIcon,
  RectangleHorizontalIcon,
  RotateCwIcon,
  SquareIcon,
  Trash2Icon,
} from "lucide-react"
import { toast } from "sonner"

import { updateBranch } from "@/app/(app)/settings/actions"
import { SalonFloor } from "@/components/salon/salon-floor"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import type { Branch } from "@/lib/branches"
import {
  createDiningTable,
  createDiningZone,
  createTableReservation,
  cancelTableReservation,
  deleteDiningTable,
  deleteDiningZone,
  reorderDiningZones,
  saveDiningLayout,
  updateDiningTable,
  updateDiningZone,
  type DiningTableInput,
} from "@/lib/table-actions"
import {
  firstFreePosition,
  groupTablesByZone,
  NO_ZONE_KEY,
  presetForTable,
  rotateDimensions,
  sizePreset,
  type SalonSizePreset,
  type SalonZoneGroup,
} from "@/lib/salon"
import {
  SALON_CANVAS,
  type TablePickerView,
  tableLabel,
  type DiningTable,
  type DiningTableShape,
  type DiningZone,
} from "@/lib/tables"
import { cn } from "cn"

import { DiningTablesCard } from "./dining-tables-card"

const SHAPE_OPTIONS: Array<{
  value: DiningTableShape
  label: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  { value: "ROUND", label: "Redonda", icon: CircleIcon },
  { value: "SQUARE", label: "Cuadrada", icon: SquareIcon },
  { value: "RECT", label: "Rectangular", icon: RectangleHorizontalIcon },
  { value: "BAR", label: "Barra", icon: MoveHorizontalIcon },
]

const SIZE_OPTIONS: Array<{ value: SalonSizePreset; label: string }> = [
  { value: "S", label: "S" },
  { value: "M", label: "M" },
  { value: "L", label: "L" },
]

function reservationDefaultValue() {
  const date = new Date(Date.now() + 60 * 60 * 1000)
  const pad = (value: number) => String(value).padStart(2, "0")

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatReservation(value: string) {
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value))
}

export function SalonSettings({
  branch,
  zones,
  tables,
  canManage,
}: {
  branch: Branch | null
  zones: DiningZone[]
  tables: DiningTable[]
  canManage: boolean
}) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const [moved, setMoved] = React.useState<
    Record<string, { posX: number; posY: number }>
  >({})
  const [created, setCreated] = React.useState<DiningTable[]>([])
  const [canvases, setCanvases] = React.useState<
    Record<string, { width: number; height: number }>
  >({})

  const localTables = React.useMemo(() => {
    const applyMoved = (table: DiningTable) =>
      moved[table.id] ? { ...table, ...moved[table.id] } : table
    const base = tables.map(applyMoved)
    const known = new Set(base.map((table) => table.id))

    return [
      ...base,
      ...created
        .map(applyMoved)
        .filter((table) => !known.has(table.id)),
    ]
  }, [tables, moved, created])

  const groups = React.useMemo(
    () => groupTablesByZone(zones, localTables),
    [zones, localTables]
  )

  const [activeZoneKey, setActiveZoneKey] = React.useState<string>(
    () => groups[0]?.key ?? NO_ZONE_KEY
  )

  const activeGroup =
    groups.find((group) => group.key === activeZoneKey) ?? groups[0] ?? null
  const activeZone = activeGroup?.id
    ? zones.find((zone) => zone.id === activeGroup.id) ?? null
    : null
  const activeZoneIndex = activeZone
    ? zones.findIndex((zone) => zone.id === activeZone.id)
    : -1

  function canvasFor(group?: SalonZoneGroup | null) {
    if (!group) return { width: SALON_CANVAS.width, height: SALON_CANVAS.height }

    return (
      (group.id ? canvases[group.id] : undefined) ?? {
        width: group.canvasWidth || SALON_CANVAS.width,
        height: group.canvasHeight || SALON_CANVAS.height,
      }
    )
  }

  const activeCanvas = canvasFor(activeGroup)

  const view = branch?.tablePickerView ?? "SALON"

  const [zoneDialog, setZoneDialog] = React.useState<
    { mode: "create" } | { mode: "rename"; zone: DiningZone } | null
  >(null)
  const [zoneName, setZoneName] = React.useState("")
  const [deletingZone, setDeletingZone] = React.useState<DiningZone | null>(
    null
  )

  const [tableDialog, setTableDialog] = React.useState<
    { mode: "create" } | { mode: "edit"; table: DiningTable } | null
  >(null)
  const [number, setNumber] = React.useState("")
  const [zoneId, setZoneId] = React.useState<string | null>(null)
  const [seats, setSeats] = React.useState("4")
  const [shape, setShape] = React.useState<DiningTableShape>("SQUARE")
  const [size, setSize] = React.useState<SalonSizePreset>("M")
  const [rotation, setRotation] = React.useState(0)
  const [active, setActive] = React.useState(true)
  const [deletingTable, setDeletingTable] =
    React.useState<DiningTable | null>(null)

  const [reservationTable, setReservationTable] =
    React.useState<DiningTable | null>(null)
  const [reservationName, setReservationName] = React.useState("")
  const [reservationParty, setReservationParty] = React.useState("2")
  const [reservationFor, setReservationFor] = React.useState(
    reservationDefaultValue
  )
  const [reservationNotes, setReservationNotes] = React.useState("")

  function run(
    action: () => Promise<{ ok: boolean; message?: string }>,
    success: string,
    after?: () => void
  ) {
    startTransition(async () => {
      const result = await action()

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo guardar el cambio")
        return
      }

      toast.success(success)
      after?.()
      router.refresh()
    })
  }

  function changeView(next: TablePickerView) {
    if (!branch || next === view) return

    startTransition(async () => {
      const result = await updateBranch(branch.id, {
        tablePickerView: next,
      })

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo cambiar la vista")
        return
      }

      toast.success(
        next === "SALON"
          ? "El selector de mesas abrirá el salón"
          : "El selector de mesas abrirá las tarjetas"
      )
      router.refresh()
    })
  }

  function openCreateZone() {
    setZoneName("")
    setZoneDialog({ mode: "create" })
  }

  function openRenameZone(zone: DiningZone) {
    setZoneName(zone.name)
    setZoneDialog({ mode: "rename", zone })
  }

  function submitZone() {
    const name = zoneName.trim()

    if (!name) {
      toast.error("Escribe el nombre de la zona")
      return
    }

    if (zoneDialog?.mode === "rename" && zoneDialog.zone.name === name) {
      toast.info("Sin cambios")
      setZoneDialog(null)
      return
    }

    if (zoneDialog?.mode === "rename") {
      const zone = zoneDialog.zone
      run(
        () => updateDiningZone(zone.id, { name }),
        "Zona actualizada",
        () => setZoneDialog(null)
      )
      return
    }

    startTransition(async () => {
      const result = await createDiningZone({ name })

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo crear la zona")
        return
      }

      toast.success("Zona creada")
      setZoneDialog(null)

      if (result.data?.id) {
        setActiveZoneKey(result.data.id)
      }

      router.refresh()
    })
  }

  function moveZone(zone: DiningZone, direction: -1 | 1) {
    const order = zones.map((entry) => entry.id)
    const index = order.indexOf(zone.id)
    const target = index + direction

    if (index < 0 || target < 0 || target >= order.length) return

    const next = [...order]
    const [movedZone] = next.splice(index, 1)
    next.splice(target, 0, movedZone)

    run(() => reorderDiningZones(next), "Orden de zonas actualizado")
  }

  function resizeCanvas(
    zone: DiningZone,
    width: number,
    height: number
  ) {
    setCanvases((previous) => ({
      ...previous,
      [zone.id]: { width, height },
    }))

    startTransition(async () => {
      const result = await updateDiningZone(zone.id, {
        canvasWidth: width,
        canvasHeight: height,
      })

      if (!result.ok) {
        setCanvases((previous) => {
          const next = { ...previous }
          delete next[zone.id]
          return next
        })
        toast.error(result.message ?? "No se pudo redimensionar la zona")
        router.refresh()
      }
    })
  }

  function openCreateTable() {
    setNumber("")
    setZoneId(activeGroup?.id ?? zones[0]?.id ?? null)
    setSeats("4")
    setShape("SQUARE")
    setSize("M")
    setRotation(0)
    setActive(true)
    setTableDialog({ mode: "create" })
  }

  function openEditTable(table: DiningTable) {
    setNumber(table.number)
    setZoneId(table.zoneId)
    setSeats(String(table.seats))
    setShape(table.shape)
    setSize(presetForTable(table))
    setRotation(table.rotation)
    setActive(table.isActive)
    setTableDialog({ mode: "edit", table })
  }

  function selectedCanvasFor(selectedZoneId: string | null) {
    const group = groups.find(
      (entry) => entry.key === (selectedZoneId ?? NO_ZONE_KEY)
    )

    return canvasFor(group)
  }

  function submitTable() {
    const trimmed = number.trim()
    const nextSeats = Number(seats)

    if (!trimmed) {
      toast.error("Escribe el número de mesa")
      return
    }

    if (!Number.isInteger(nextSeats) || nextSeats < 1 || nextSeats > 50) {
      toast.error("Los asientos deben ser un entero entre 1 y 50")
      return
    }

    const targetRotation = shape === "ROUND" ? 0 : rotation
    const baseDimensions = sizePreset(shape, size)
    const dimensions = rotateDimensions(
      baseDimensions.width,
      baseDimensions.height,
      targetRotation
    )

    if (tableDialog?.mode === "create") {
      const zoneTables = localTables.filter(
        (table) => (table.zoneId ?? null) === (zoneId ?? null)
      )
      const position = firstFreePosition(
        zoneTables,
        dimensions.width,
        dimensions.height,
        selectedCanvasFor(zoneId)
      )

      startTransition(async () => {
        const result = await createDiningTable({
          number: trimmed,
          zoneId,
          seats: nextSeats,
          shape,
          rotation: targetRotation,
          ...dimensions,
          ...position,
        })

        if (!result.ok) {
          toast.error(result.message ?? "No se pudo crear la mesa")
          return
        }

        toast.success("Mesa creada")
        setTableDialog(null)
        setActiveZoneKey(zoneId ?? NO_ZONE_KEY)

        if (result.data) {
          const newTable = result.data
          setCreated((previous) => [
            ...previous.filter((table) => table.id !== newTable.id),
            newTable,
          ])
        }

        router.refresh()
      })
      return
    }

    if (tableDialog?.mode !== "edit") return

    const table = tableDialog.table
    const changes: DiningTableInput = {}

    if (trimmed !== table.number) changes.number = trimmed
    if ((zoneId ?? null) !== table.zoneId) changes.zoneId = zoneId ?? null
    if (nextSeats !== table.seats) changes.seats = nextSeats
    if (active !== table.isActive) changes.isActive = active
    if (targetRotation !== table.rotation) {
      changes.rotation = targetRotation
    }

    if (shape !== table.shape) {
      changes.shape = shape
      changes.width = dimensions.width
      changes.height = dimensions.height
    } else if (
      dimensions.width !== table.width ||
      dimensions.height !== table.height
    ) {
      changes.width = dimensions.width
      changes.height = dimensions.height
    }

    if (Object.keys(changes).length === 0) {
      toast.info("Sin cambios")
      setTableDialog(null)
      return
    }

    startTransition(async () => {
      const result = await updateDiningTable(table.id, changes)

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo actualizar la mesa")
        return
      }

      toast.success("Mesa actualizada")
      setTableDialog(null)

      if (changes.zoneId !== undefined) {
        setActiveZoneKey(changes.zoneId ?? NO_ZONE_KEY)
      }

      setMoved((previous) => {
        const next = { ...previous }
        delete next[table.id]
        return next
      })

      if (result.data) {
        const updatedTable = result.data
        setCreated((previous) =>
          previous.map((entry) =>
            entry.id === updatedTable.id ? updatedTable : entry
          )
        )
      }

      router.refresh()
    })
  }

  function moveTable(tableId: string, posX: number, posY: number) {
    setMoved((previous) => ({
      ...previous,
      [tableId]: { posX, posY },
    }))

    startTransition(async () => {
      const result = await saveDiningLayout([{ id: tableId, posX, posY }])

      if (!result.ok) {
        setMoved((previous) => {
          const next = { ...previous }
          delete next[tableId]
          return next
        })
        toast.error(result.message ?? "No se pudo guardar la posición")
        router.refresh()
      }
    })
  }

  function openReserve(table: DiningTable) {
    setReservationTable(table)
    setReservationName("")
    setReservationParty("2")
    setReservationFor(reservationDefaultValue())
    setReservationNotes("")
    setTableDialog(null)
  }

  function submitReservation() {
    if (!reservationTable) return

    const name = reservationName.trim()
    const partySize = Number(reservationParty)
    const reservedFor = new Date(reservationFor)

    if (!name) {
      toast.error("Escribe el nombre del cliente")
      return
    }

    if (!Number.isInteger(partySize) || partySize < 1 || partySize > 50) {
      toast.error("Las personas deben ser un entero entre 1 y 50")
      return
    }

    if (Number.isNaN(reservedFor.getTime())) {
      toast.error("Elige una fecha y hora válidas")
      return
    }

    startTransition(async () => {
      const result = await createTableReservation(reservationTable.id, {
        customerName: name,
        partySize,
        reservedFor: reservedFor.toISOString(),
        notes: reservationNotes.trim() || undefined,
      })

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo crear la reserva")
        return
      }

      toast.success("Mesa reservada")

      if (result.data) {
        const reservation = result.data
        setCreated((previous) =>
          previous.map((table) =>
            table.id === reservationTable.id
              ? { ...table, reservation }
              : table
          )
        )
      }

      setReservationTable(null)
      router.refresh()
    })
  }

  function cancelReservation(table: DiningTable) {
    if (!table.reservation) return

    run(
      () => cancelTableReservation(table.reservation!.id),
      "Reserva cancelada",
      () => setTableDialog(null)
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Vista del selector de mesas</CardTitle>
          <CardDescription>
            El plano se abre al elegir mesa en el POS. En teléfono siempre se
            usan tarjetas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">Vista de salón</span>
              <span className="text-xs text-muted-foreground">
                {view === "SALON"
                  ? "El selector muestra el plano con las mesas acomodadas."
                  : "El selector muestra tarjetas agrupadas por zona."}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "text-sm",
                  view === "CARDS"
                    ? "font-medium text-foreground"
                    : "text-muted-foreground"
                )}
              >
                Tarjetas
              </span>
              <Switch
                checked={view === "SALON"}
                onCheckedChange={(checked) =>
                  changeView(checked ? "SALON" : "CARDS")
                }
                disabled={!canManage || !branch || pending}
                aria-label="Vista de salón"
              />
              <span
                className={cn(
                  "text-sm",
                  view === "SALON"
                    ? "font-medium text-foreground"
                    : "text-muted-foreground"
                )}
              >
                Salón
              </span>
            </div>
          </div>

          {!branch ? (
            <p className="mt-3 text-xs text-muted-foreground">
              Selecciona una sucursal en la barra lateral para configurar su
              salón.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Plano del salón</CardTitle>
          <CardDescription>
            Crea zonas y acomoda mesas redondas, cuadradas, rectangulares o
            barras. Arrastra una mesa: se ajusta a la cuadrícula y la posición
            se guarda al soltar. Usa el tirador de la esquina para cambiar el
            tamaño del área.
          </CardDescription>
          <Badge variant="outline" className="w-fit">
            {localTables.filter((table) => table.isActive).length} mesas activas
          </Badge>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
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
                    group.key === activeGroup?.key ? "secondary" : "outline"
                  }
                >
                  {group.tables.length}
                </Badge>
              </Button>
            ))}

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={openCreateZone}
              disabled={!canManage || !branch || pending}
            >
              <PlusIcon />
              Zona
            </Button>
          </div>

          {activeZone ? (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-xs text-muted-foreground">
                Zona activa:
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => openRenameZone(activeZone)}
                disabled={!canManage || !branch || pending}
              >
                <PencilIcon />
                Renombrar
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="Mover zona arriba"
                onClick={() => moveZone(activeZone, -1)}
                disabled={
                  !canManage || !branch || pending || activeZoneIndex <= 0
                }
              >
                <ChevronUpIcon />
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="Mover zona abajo"
                onClick={() => moveZone(activeZone, 1)}
                disabled={
                  !canManage ||
                  !branch ||
                  pending ||
                  activeZoneIndex < 0 ||
                  activeZoneIndex >= zones.length - 1
                }
              >
                <ChevronDownIcon />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => setDeletingZone(activeZone)}
                disabled={!canManage || !branch || pending}
              >
                <Trash2Icon />
                Eliminar
              </Button>
              <span className="ml-auto text-xs tabular-nums text-muted-foreground">
                Área {activeCanvas.width} × {activeCanvas.height}
              </span>
            </div>
          ) : null}

          {groups.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-8 text-center">
              <p className="text-sm text-muted-foreground">
                Todavía no hay zonas. Crea la primera para empezar a acomodar
                mesas.
              </p>
              <Button
                type="button"
                onClick={openCreateZone}
                disabled={!canManage || !branch || pending}
              >
                <PlusIcon />
                Crear zona
              </Button>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <div className="min-w-[640px]">
                  <SalonFloor
                    tables={activeGroup?.tables ?? []}
                    mode="edit"
                    canvas={activeCanvas}
                    onTableClick={openEditTable}
                    onMoveTable={moveTable}
                    onResizeCanvas={
                      activeZone
                        ? (width, height) =>
                            resizeCanvas(activeZone, width, height)
                        : undefined
                    }
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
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

                <Button
                  type="button"
                  onClick={openCreateTable}
                  disabled={!canManage || !branch || pending}
                >
                  <PlusIcon />
                  Agregar mesa
                </Button>
              </div>

              {pending ? (
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2Icon className="size-3 animate-spin" />
                  Guardando cambios…
                </p>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      <DiningTablesCard
        tables={localTables}
        zones={zones}
        canManage={canManage && Boolean(branch)}
      />

      <Dialog
        open={zoneDialog !== null}
        onOpenChange={(open) => !open && setZoneDialog(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {zoneDialog?.mode === "rename" ? "Renombrar zona" : "Nueva zona"}
            </DialogTitle>
            <DialogDescription>
              Las zonas agrupan mesas y se muestran como pestañas en el POS.
            </DialogDescription>
          </DialogHeader>

          <Field>
            <FieldLabel htmlFor="salon-zone-name">Nombre</FieldLabel>
            <Input
              id="salon-zone-name"
              value={zoneName}
              onChange={(event) => setZoneName(event.target.value)}
              placeholder="Terraza"
              maxLength={40}
            />
          </Field>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setZoneDialog(null)}
              disabled={pending}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={submitZone}
              disabled={pending || !zoneName.trim()}
            >
              {pending ? <Loader2Icon className="animate-spin" /> : null}
              {zoneDialog?.mode === "rename" ? "Guardar" : "Crear zona"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={tableDialog !== null}
        onOpenChange={(open) => !open && setTableDialog(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {tableDialog?.mode === "edit"
                ? `Editar ${tableLabel(tableDialog.table)}`
                : "Nueva mesa"}
            </DialogTitle>
            <DialogDescription>
              Elige la forma y el tamaño. La mesa se coloca en el primer hueco
              libre y luego puedes arrastrarla.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="salon-table-number">Número</FieldLabel>
                <Input
                  id="salon-table-number"
                  value={number}
                  onChange={(event) => setNumber(event.target.value)}
                  placeholder="4"
                  maxLength={20}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="salon-table-seats">Asientos</FieldLabel>
                <Input
                  id="salon-table-seats"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={50}
                  value={seats}
                  onChange={(event) => setSeats(event.target.value)}
                />
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="salon-table-zone">Zona</FieldLabel>
              <Select
                value={zoneId ?? NO_ZONE_KEY}
                onValueChange={(value) =>
                  setZoneId(value === NO_ZONE_KEY ? null : value)
                }
                items={[
                  ...zones.map((zone) => ({
                    value: zone.id,
                    label: zone.name,
                  })),
                  { value: NO_ZONE_KEY, label: "Sin zona" },
                ]}
              >
                <SelectTrigger id="salon-table-zone" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {zones.map((zone) => (
                    <SelectItem key={zone.id} value={zone.id}>
                      {zone.name}
                    </SelectItem>
                  ))}
                  <SelectItem value={NO_ZONE_KEY}>Sin zona</SelectItem>
                </SelectContent>
              </Select>
            </Field>

            <div className="flex flex-col gap-2">
              <Label>Forma</Label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SHAPE_OPTIONS.map((option) => {
                  const Icon = option.icon
                  const selected = shape === option.value

                  return (
                    <Button
                      key={option.value}
                      type="button"
                      variant={selected ? "default" : "outline"}
                      className="justify-center gap-1.5 px-1.5"
                      aria-pressed={selected}
                      onClick={() => {
                        setShape(option.value)
                        if (option.value === "ROUND") setRotation(0)
                      }}
                    >
                      <Icon className="size-3.5 shrink-0" />
                      <span className="truncate text-xs">{option.label}</span>
                    </Button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label>Tamaño</Label>
              <div className="flex gap-2">
                {SIZE_OPTIONS.map((option) => (
                  <Button
                    key={option.value}
                    type="button"
                    variant={size === option.value ? "default" : "outline"}
                    className="min-w-14"
                    aria-pressed={size === option.value}
                    onClick={() => setSize(option.value)}
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
            </div>

            {shape !== "ROUND" ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRotation(rotation === 0 ? 90 : 0)}
                >
                  <RotateCwIcon />
                  Rotar 90°
                </Button>
                <span className="text-xs text-muted-foreground">
                  {rotation % 180 === 0 ? "Horizontal" : "Vertical"}
                </span>
              </div>
            ) : null}

            {tableDialog?.mode === "edit" ? (
              <>
                <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-medium">Mesa activa</span>
                    <span className="text-xs text-muted-foreground">
                      Las inactivas no aparecen en el POS.
                    </span>
                  </div>
                  <Switch
                    checked={active}
                    onCheckedChange={setActive}
                    aria-label="Mesa activa"
                  />
                </div>

                <div className="flex flex-col gap-2 rounded-lg border p-3">
                  <span className="text-sm font-medium">Reserva</span>

                  {tableDialog.table.reservation ? (
                    <>
                      <p className="text-sm">
                        {tableDialog.table.reservation.customerName} ·{" "}
                        {tableDialog.table.reservation.partySize} persona
                        {tableDialog.table.reservation.partySize === 1
                          ? ""
                          : "s"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatReservation(
                          tableDialog.table.reservation.reservedFor
                        )}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-fit text-destructive hover:text-destructive"
                        onClick={() => cancelReservation(tableDialog.table)}
                        disabled={pending}
                      >
                        Cancelar reserva
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-fit"
                      onClick={() => openReserve(tableDialog.table)}
                      disabled={pending}
                    >
                      <CalendarIcon />
                      Reservar mesa
                    </Button>
                  )}
                </div>
              </>
            ) : null}
          </div>

          <DialogFooter className="sm:justify-between">
            {tableDialog?.mode === "edit" ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:text-destructive sm:mr-auto"
                onClick={() => {
                  setDeletingTable(tableDialog.table)
                  setTableDialog(null)
                }}
                disabled={pending}
              >
                <Trash2Icon />
                Eliminar
              </Button>
            ) : (
              <span />
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={() => setTableDialog(null)}
                disabled={pending}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={submitTable}
                disabled={pending || !number.trim()}
              >
                {pending ? <Loader2Icon className="animate-spin" /> : null}
                {tableDialog?.mode === "edit" ? "Guardar" : "Crear mesa"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={reservationTable !== null}
        onOpenChange={(open) => !open && setReservationTable(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Reservar{" "}
              {reservationTable ? tableLabel(reservationTable) : "mesa"}
            </DialogTitle>
            <DialogDescription>
              La mesa se marcará como reservada en el salón y en el selector
              del POS.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <Field>
              <FieldLabel htmlFor="reservation-name">Cliente</FieldLabel>
              <Input
                id="reservation-name"
                value={reservationName}
                onChange={(event) => setReservationName(event.target.value)}
                placeholder="Nombre de la reserva"
                maxLength={80}
              />
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="reservation-party">Personas</FieldLabel>
                <Input
                  id="reservation-party"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={50}
                  value={reservationParty}
                  onChange={(event) =>
                    setReservationParty(event.target.value)
                  }
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="reservation-time">
                  Fecha y hora
                </FieldLabel>
                <Input
                  id="reservation-time"
                  type="datetime-local"
                  value={reservationFor}
                  onChange={(event) => setReservationFor(event.target.value)}
                />
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="reservation-notes">Notas</FieldLabel>
              <Textarea
                id="reservation-notes"
                value={reservationNotes}
                onChange={(event) => setReservationNotes(event.target.value)}
                placeholder="Opcional"
                maxLength={300}
                rows={2}
              />
            </Field>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setReservationTable(null)}
              disabled={pending}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={submitReservation}
              disabled={pending || !reservationName.trim()}
            >
              {pending ? <Loader2Icon className="animate-spin" /> : null}
              Reservar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deletingZone !== null}
        onOpenChange={(open) => !open && setDeletingZone(null)}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive">
              <Trash2Icon />
            </AlertDialogMedia>
            <AlertDialogTitle>¿Eliminar zona?</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingZone
                ? `La zona «${deletingZone.name}» se eliminará. Solo es posible si no tiene mesas.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (!deletingZone) return
                const zone = deletingZone
                setDeletingZone(null)
                run(
                  () => deleteDiningZone(zone.id),
                  "Zona eliminada",
                  () =>
                    setActiveZoneKey(
                      groups.find((group) => group.id !== zone.id)?.key ??
                        NO_ZONE_KEY
                    )
                )
              }}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={deletingTable !== null}
        onOpenChange={(open) => !open && setDeletingTable(null)}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive">
              <Trash2Icon />
            </AlertDialogMedia>
            <AlertDialogTitle>¿Eliminar mesa?</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingTable
                ? `La mesa ${deletingTable.number} se eliminará. Si tiene cuentas abiertas, ciérralas antes de eliminarla.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (!deletingTable) return
                const table = deletingTable
                setDeletingTable(null)
                setCreated((previous) =>
                  previous.filter((entry) => entry.id !== table.id)
                )
                run(() => deleteDiningTable(table.id), "Mesa eliminada")
              }}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
