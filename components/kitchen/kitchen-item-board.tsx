"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  CheckIcon,
  ClockIcon,
  FlameIcon,
  HandPlatterIcon,
  Loader2Icon,
  LockIcon,
  RefreshCwIcon,
  TimerIcon,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Item, ItemGroup, ItemSeparator } from "@/components/ui/item"
import { API_BASE_URL } from "@/lib/api-base"
import {
  type KitchenDeliveryPolicy,
  type KitchenItem,
  type KitchenItemStatus,
} from "@/lib/orders"
import {
  releaseKitchenItem,
  transitionKitchenItem,
} from "@/lib/order-actions"
import { cn } from "@/lib/utils"

const STATUS_LABELS: Record<KitchenItemStatus, string> = {
  PENDING: "Pendiente",
  PREPARING: "Preparando",
  READY: "Listo",
  PICKED_UP: "Recogido",
  DELIVERED: "Entregado",
  VOID: "Anulado",
}

const STATUS_STYLES: Record<KitchenItemStatus, string> = {
  PENDING: "border-muted-foreground/30 text-muted-foreground",
  PREPARING: "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  READY: "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  PICKED_UP: "border-sky-500/50 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  DELIVERED: "border-muted-foreground/20 text-muted-foreground",
  VOID: "border-destructive/40 text-destructive",
}

type StatusFilter = "all" | "PENDING" | "PREPARING" | "READY" | "DELIVERED"

function serviceLabel(item: KitchenItem) {
  if (item.tableNumber) return `Mesa ${item.tableNumber}`
  if (item.channel === "DELIVERY") return "A domicilio"
  if (item.channel === "PHONE") return "Teléfono"
  if (item.channel === "COUNTER") {
    return item.isTakeaway ? "Para llevar" : "Mostrador"
  }
  return "Cuenta"
}

function minutesSince(value: string | null, now: number) {
  if (!value) return 0

  return Math.max(
    0,
    Math.floor((now - new Date(value).getTime()) / 60_000)
  )
}

function clock(value: string | null) {
  if (!value) return ""

  return new Date(value).toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
  })
}

function ItemCard({
  item,
  next,
  now,
  canWork,
  pendingId,
  onTransition,
  onRelease,
}: {
  item: KitchenItem
  next: boolean
  now: number
  canWork: boolean
  pendingId: string | null
  onTransition: (item: KitchenItem, status: KitchenItemStatus) => void
  onRelease: (item: KitchenItem) => void
}) {
  const busy = pendingId === item.id
  const elapsed = minutesSince(item.startedAt ?? item.sentAt, now)
  const waiting = minutesSince(item.sentAt, now)
  const readyMinutes = minutesSince(item.readyAt, now)
  const statusLabel =
    item.held ? "Listo en espera" : STATUS_LABELS[item.status]

  return (
    <Item
      className={cn(
        "flex-col items-stretch gap-3 rounded-lg border bg-card p-3",
        next && "border-primary/60 ring-1 ring-primary/30"
      )}
    >
      <div className="flex w-full items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-medium">{serviceLabel(item)}</span>
            {item.ticketNumber ? (
              <span className="text-xs text-muted-foreground">
                #{item.ticketNumber}
              </span>
            ) : null}
            {item.prioritized ? (
              <Badge variant="success" size="sm">
                Priorizada
              </Badge>
            ) : null}
            {next ? (
              <Badge variant="default" size="sm">
                Siguiente
              </Badge>
            ) : null}
          </div>
          <p className="text-base font-semibold">
            {item.quantity}× {item.itemName}
            {item.variantName ? ` · ${item.variantName}` : ""}
          </p>
          <p className="text-xs text-muted-foreground">
            {[
              item.customerName,
              item.guestName,
              item.stationName ?? "Cocina",
              `Llegó ${clock(item.sentAt)}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <Badge
            variant="outline"
            size="sm"
            className={cn("border", STATUS_STYLES[item.status])}
          >
            {statusLabel}
          </Badge>
          <span className="text-xs text-muted-foreground tabular-nums">
            {item.prepMinutes > 0
              ? `${item.prepMinutes} min prep.`
              : "Sin tiempo"}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <TimerIcon className="size-3.5" />
          {item.status === "PENDING"
            ? `${waiting} min esperando`
            : `${elapsed} min en cocina`}
        </span>
        {item.status === "READY" ? (
          <span className="flex items-center gap-1">
            <CheckIcon className="size-3.5 text-emerald-600" />
            Listo hace {readyMinutes} min
          </span>
        ) : null}
        {item.status === "DELIVERED" ? (
          <span className="flex items-center gap-1">
            <CheckIcon className="size-3.5 text-muted-foreground" />
            Entregado {clock(item.deliveredAt)}
          </span>
        ) : null}
        {item.targetReadyAt && item.status !== "DELIVERED" ? (
          <span className="flex items-center gap-1">
            <ClockIcon className="size-3.5" />
            Objetivo {clock(item.targetReadyAt)}
          </span>
        ) : null}
        {item.suggestedStartAt && item.status === "PENDING" ? (
          <span className="flex items-center gap-1">
            <FlameIcon className="size-3.5" />
            Sugerido{" "}
            {new Date(item.suggestedStartAt).getTime() <= now
              ? "ahora"
              : clock(item.suggestedStartAt)}
          </span>
        ) : null}
      </div>

      {item.options.length > 0 || item.extras.length > 0 || item.exclusions.length > 0 ? (
        <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
          {item.options.map((option) => (
            <span key={option.id}>
              {option.groupName}: {option.kitchenLabel ?? option.optionName}
            </span>
          ))}
          {item.extras.map((extra) => (
            <span key={extra.id}>+ {extra.name}</span>
          ))}
          {item.exclusions.length > 0 ? (
            <span>
              Sin {item.exclusions.map((entry) => entry.name).join(", ")}
            </span>
          ) : null}
        </div>
      ) : null}

      {item.notes ? (
        <p className="rounded-md border border-amber-500/30 bg-amber-500/5 px-2 py-1 text-xs italic text-amber-700 dark:text-amber-300">
          “{item.notes}”
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {canWork && item.status === "PENDING" ? (
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() => onTransition(item, "PREPARING")}
          >
            {busy ? (
              <Loader2Icon data-icon="inline-start" className="animate-spin" />
            ) : (
              <FlameIcon data-icon="inline-start" />
            )}
            Empezar
          </Button>
        ) : null}
        {canWork && item.status === "PREPARING" ? (
          <Button
            type="button"
            size="sm"
            variant="success"
            disabled={busy}
            onClick={() => onTransition(item, "READY")}
          >
            {busy ? (
              <Loader2Icon data-icon="inline-start" className="animate-spin" />
            ) : (
              <CheckIcon data-icon="inline-start" />
            )}
            Marcar listo
          </Button>
        ) : null}
        {canWork && item.status === "READY" ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => onTransition(item, "PREPARING")}
          >
            {busy ? (
              <Loader2Icon data-icon="inline-start" className="animate-spin" />
            ) : (
              <FlameIcon data-icon="inline-start" />
            )}
            Devolver a preparación
          </Button>
        ) : null}
        {canWork && item.status === "READY" && item.held ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => onRelease(item)}
          >
            {busy ? (
              <Loader2Icon data-icon="inline-start" className="animate-spin" />
            ) : (
              <LockIcon data-icon="inline-start" />
            )}
            Adelantar
          </Button>
        ) : null}
        {item.status === "READY" && !item.held ? (
          <span className="flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-300">
            <HandPlatterIcon className="size-3.5" />
            Esperando entrega en el POS
          </span>
        ) : null}
      </div>
    </Item>
  )
}

/**
 * Cola de trabajo por artículo. Convive con el tablero por comanda y se
 * actualiza por SSE igual que la cocina actual.
 */
export function KitchenItemBoard({
  items,
  canWork,
  deliveryPolicy,
  serverNow,
}: {
  items: KitchenItem[]
  canWork: boolean
  deliveryPolicy: KitchenDeliveryPolicy
  serverNow: string
}) {
  const router = useRouter()
  const [now, setNow] = React.useState(() => new Date(serverNow).getTime())
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all")
  const [station, setStation] = React.useState<string>("all")
  const [pendingId, setPendingId] = React.useState<string | null>(null)
  const [connected, setConnected] = React.useState(false)

  React.useEffect(() => {
    const update = () => setNow(Date.now())
    const immediate = setTimeout(update, 0)
    const timer = setInterval(update, 30_000)

    return () => {
      clearTimeout(immediate)
      clearInterval(timer)
    }
  }, [])

  React.useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") {
      return
    }

    let timer: ReturnType<typeof setTimeout> | null = null
    const scheduleRefresh = () => {
      if (timer) return

      timer = setTimeout(() => {
        timer = null
        if (!document.hidden) router.refresh()
      }, 2_000)
    }

    const source = new EventSource(`${API_BASE_URL}/kitchen/stream`, {
      withCredentials: true,
    })

    source.onopen = () => setConnected(true)
    source.onerror = () => setConnected(false)
    source.onmessage = () => {
      scheduleRefresh()
    }

    return () => {
      source.close()
      if (timer) clearTimeout(timer)
    }
  }, [router])

  React.useEffect(() => {
    if (connected) return

    const timer = setInterval(() => {
      if (!document.hidden) router.refresh()
    }, 15_000)

    return () => clearInterval(timer)
  }, [connected, router])

  const stations = React.useMemo(() => {
    const map = new Map<string, string>()

    for (const item of items) {
      map.set(item.stationId ?? "cocina", item.stationName ?? "Cocina")
    }

    return [...map.entries()]
  }, [items])

  const visible = React.useMemo(
    () =>
      items.filter((item) => {
        if (statusFilter !== "all" && item.status !== statusFilter) {
          return false
        }

        if (station !== "all" && (item.stationId ?? "cocina") !== station) {
          return false
        }

        return true
      }),
    [items, station, statusFilter]
  )

  const nextId = React.useMemo(() => {
    const pending = items.filter(
      (item) => item.status === "PENDING" && !item.held
    )
    const due = pending.find(
      (item) => new Date(item.suggestedStartAt).getTime() <= now
    )

    return (due ?? pending[0])?.id ?? null
  }, [items, now])

  const counts = React.useMemo(() => {
    return items.reduce(
      (acc, item) => {
        if (item.status === "PENDING") acc.pending++
        if (item.status === "PREPARING") acc.preparing++
        if (item.status === "READY") acc.ready++
        if (item.status === "DELIVERED") acc.delivered++
        if (item.held) acc.held++
        return acc
      },
      { pending: 0, preparing: 0, ready: 0, delivered: 0, held: 0 }
    )
  }, [items])

  const run = async (key: string, action: () => Promise<{ ok: boolean; message?: string }>) => {
    setPendingId(key)

    try {
      const result = await action()

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo actualizar el artículo")
        return
      }

      router.refresh()
    } finally {
      setPendingId(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-heading text-lg font-medium">Por artículo</h2>
          <p className="text-xs text-muted-foreground">
            Cola sugerida según llegada, tiempo de preparación y política de
            entrega.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            {deliveryPolicy === "TOGETHER"
              ? "Entrega conjunta"
              : "Entrega por artículo"}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.refresh()}
          >
            <RefreshCwIcon data-icon="inline-start" />
            Actualizar
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        <Badge variant="outline">Pendientes {counts.pending}</Badge>
        <Badge variant="outline">Preparando {counts.preparing}</Badge>
        <Badge variant="outline">Listos {counts.ready}</Badge>
        {counts.held > 0 ? (
          <Badge variant="outline">Retenidos {counts.held}</Badge>
        ) : null}
        {counts.delivered > 0 ? (
          <Badge variant="outline">Entregados {counts.delivered}</Badge>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1">
          {(
            [
              ["all", "Todos"],
              ["PENDING", "Pendientes"],
              ["PREPARING", "Preparando"],
              ["READY", "Listos"],
              ["DELIVERED", "Entregados"],
            ] as Array<[StatusFilter, string]>
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={statusFilter === value ? "default" : "outline"}
              onClick={() => setStatusFilter(value)}
            >
              {label}
            </Button>
          ))}
        </div>

        {stations.length > 1 ? (
          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              size="sm"
              variant={station === "all" ? "secondary" : "ghost"}
              onClick={() => setStation("all")}
            >
              Todas las estaciones
            </Button>
            {stations.map(([id, name]) => (
              <Button
                key={id}
                type="button"
                size="sm"
                variant={station === id ? "secondary" : "ghost"}
                onClick={() => setStation(id)}
              >
                {name}
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          No hay artículos en esta vista.
        </p>
      ) : (
        <ItemGroup className="gap-2">
          {visible.map((item, index) => (
            <React.Fragment key={item.id}>
              {index > 0 ? <ItemSeparator /> : null}
              <ItemCard
                item={item}
                next={item.id === nextId}
                now={now}
                canWork={canWork}
                pendingId={pendingId}
                onTransition={(entry, status) =>
                  void run(entry.id, () =>
                    transitionKitchenItem(entry.id, status)
                  )
                }
                onRelease={(entry) =>
                  void run(entry.id, () => releaseKitchenItem(entry.id))
                }
              />
            </React.Fragment>
          ))}
        </ItemGroup>
      )}
    </div>
  )
}
