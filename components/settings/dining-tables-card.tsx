"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2Icon, PencilIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react"
import { toast } from "sonner"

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
import { Field, FieldLabel } from "@/components/ui/field"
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
  firstFreePosition,
  NO_ZONE_KEY,
  SALON_STATUS_LABELS,
  rotateDimensions,
  sizePreset,
  tableStatus,
} from "@/lib/salon"
import type { ActionResult } from "@/lib/server-api"
import {
  createDiningTable,
  deleteDiningTable,
  updateDiningTable,
  type DiningTableInput,
} from "@/lib/table-actions"
import {
  SALON_CANVAS,
  tableLabel,
  type DiningTable,
  type DiningTableShape,
  type DiningZone,
} from "@/lib/tables"

const SHAPE_LABELS: Record<DiningTableShape, string> = {
  ROUND: "Redonda",
  SQUARE: "Cuadrada",
  RECT: "Rectangular",
  BAR: "Barra",
}

export function DiningTablesCard({
  tables,
  zones,
  canManage,
}: {
  tables: DiningTable[]
  zones: DiningZone[]
  canManage: boolean
}) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const [editing, setEditing] = React.useState<DiningTable | null>(null)
  const [number, setNumber] = React.useState("")
  const [zoneId, setZoneId] = React.useState<string | null>(
    zones[0]?.id ?? null
  )
  const [shape, setShape] = React.useState<DiningTableShape>("SQUARE")
  const [seats, setSeats] = React.useState("4")
  const [deleting, setDeleting] = React.useState<DiningTable | null>(null)

  function reset() {
    setEditing(null)
    setNumber("")
    setZoneId(zones[0]?.id ?? null)
    setShape("SQUARE")
    setSeats("4")
  }

  function startEdit(table: DiningTable) {
    setEditing(table)
    setNumber(table.number)
    setZoneId(table.zoneId)
    setShape(table.shape)
    setSeats(String(table.seats))
  }

  function run(
    action: () => Promise<ActionResult<unknown>>,
    success: string
  ) {
    startTransition(async () => {
      const result = await action()

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo guardar la mesa")
        return
      }

      toast.success(success)
      reset()
      router.refresh()
    })
  }

  function submit() {
    const nextSeats = Number(seats)

    if (!number.trim()) {
      toast.error("Escribe el número de mesa")
      return
    }

    if (!Number.isInteger(nextSeats) || nextSeats < 1 || nextSeats > 50) {
      toast.error("Los asientos deben ser un entero entre 1 y 50")
      return
    }

    if (!editing) {
      const dimensions = sizePreset(shape, "M")
      const zoneTables = tables.filter(
        (table) => (table.zoneId ?? null) === (zoneId ?? null)
      )
      const zone = zones.find((entry) => entry.id === zoneId)
      const canvas = zone
        ? { width: zone.canvasWidth, height: zone.canvasHeight }
        : SALON_CANVAS
      const position = firstFreePosition(
        zoneTables,
        dimensions.width,
        dimensions.height,
        canvas
      )

      run(
        () =>
          createDiningTable({
            number: number.trim(),
            zoneId,
            seats: nextSeats,
            shape,
            ...dimensions,
            ...position,
          }),
        "Mesa creada"
      )
      return
    }

    const changes: DiningTableInput = {}
    if (number.trim() !== editing.number) changes.number = number.trim()
    if ((zoneId ?? null) !== editing.zoneId) changes.zoneId = zoneId ?? null
    if (nextSeats !== editing.seats) changes.seats = nextSeats

    if (shape !== editing.shape) {
      const base = sizePreset(shape, "M")
      const dimensions = rotateDimensions(
        base.width,
        base.height,
        editing.rotation
      )
      changes.shape = shape
      changes.width = dimensions.width
      changes.height = dimensions.height
    }

    if (Object.keys(changes).length === 0) {
      toast.info("Sin cambios")
      reset()
      return
    }

    run(() => updateDiningTable(editing.id, changes), "Mesa actualizada")
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Mesas</CardTitle>
        <CardDescription>
          Mesas del salón con asientos y zona. Las mesas ocupadas no se pueden
          elegir para una cuenta nueva; se pueden juntar desde el POS.
        </CardDescription>
        <Badge variant="outline" className="w-fit">
          {tables.filter((table) => table.isActive).length} activas
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {canManage ? (
          <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3">
            <span className="text-sm font-medium">
              {editing ? `Editar Mesa ${editing.number}` : "Nueva mesa"}
            </span>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_6rem_minmax(0,1fr)_auto] lg:items-end">
              <Field>
                <FieldLabel htmlFor="table-number">Número</FieldLabel>
                <Input
                  id="table-number"
                  value={number}
                  onChange={(event) => setNumber(event.target.value)}
                  placeholder="4"
                  maxLength={20}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="table-zone">Zona</FieldLabel>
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
                  <SelectTrigger id="table-zone" className="w-full">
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
              <Field>
                <FieldLabel htmlFor="table-seats">Asientos</FieldLabel>
                <Input
                  id="table-seats"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={50}
                  value={seats}
                  onChange={(event) => setSeats(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="table-shape">Forma</FieldLabel>
                <Select
                  value={shape}
                  onValueChange={(value) =>
                    setShape((value ?? "SQUARE") as DiningTableShape)
                  }
                  items={(
                    Object.keys(SHAPE_LABELS) as DiningTableShape[]
                  ).map((value) => ({
                    value,
                    label: SHAPE_LABELS[value],
                  }))}
                >
                  <SelectTrigger id="table-shape" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(SHAPE_LABELS) as DiningTableShape[]).map(
                      (value) => (
                        <SelectItem key={value} value={value}>
                          {SHAPE_LABELS[value]}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
              </Field>
              <div className="flex items-center gap-2">
                {editing ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={reset}
                    aria-label="Cancelar edición"
                  >
                    <XIcon />
                  </Button>
                ) : null}
                <Button
                  type="button"
                  onClick={submit}
                  disabled={pending || !number.trim()}
                >
                  {pending ? (
                    <Loader2Icon className="animate-spin" />
                  ) : editing ? (
                    <PencilIcon />
                  ) : (
                    <PlusIcon />
                  )}
                  {editing ? "Guardar" : "Agregar"}
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {tables.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin mesas todavía.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {tables.map((table) => (
              <li
                key={table.id}
                className="flex flex-wrap items-center gap-3 px-3 py-2.5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">
                    {tableLabel(table)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {SHAPE_LABELS[table.shape]} ·{" "}
                    {table.zone?.name || "Sin zona"} · {table.seats} asiento
                    {table.seats === 1 ? "" : "s"} ·{" "}
                    {SALON_STATUS_LABELS[tableStatus(table)]}
                    {table.reservation
                      ? ` · ${table.reservation.customerName}`
                      : ""}
                  </span>
                </span>
                <Badge variant={table.isActive ? "secondary" : "outline"}>
                  {table.isActive ? "Activa" : "Inactiva"}
                </Badge>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => startEdit(table)}
                  disabled={!canManage || pending}
                  aria-label={`Editar ${tableLabel(table)}`}
                >
                  <PencilIcon />
                </Button>
                <Switch
                  checked={table.isActive}
                  disabled={!canManage || pending}
                  onCheckedChange={(checked) =>
                    run(
                      () =>
                        updateDiningTable(table.id, { isActive: checked }),
                      checked ? "Mesa activada" : "Mesa desactivada"
                    )
                  }
                  aria-label={`Activar ${tableLabel(table)}`}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setDeleting(table)}
                  disabled={!canManage || pending}
                  aria-label={`Eliminar ${tableLabel(table)}`}
                >
                  <Trash2Icon />
                </Button>
              </li>
            ))}
          </ul>
        )}

        {!canManage ? (
          <p className="text-xs text-muted-foreground">
            Solo administración puede crear o cambiar mesas.
          </p>
        ) : null}
      </CardContent>

      <AlertDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive">
              <Trash2Icon />
            </AlertDialogMedia>
            <AlertDialogTitle>¿Eliminar mesa?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting
                ? `La mesa ${deleting.number} se eliminará. Si tiene cuentas abiertas, ciérralas antes de eliminarla.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (!deleting) return
                run(
                  () => deleteDiningTable(deleting.id),
                  "Mesa eliminada"
                )
                setDeleting(null)
              }}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
