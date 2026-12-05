"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  ConciergeBellIcon,
  ListOrderedIcon,
  Loader2Icon,
  RefreshCwIcon,
  SparklesIcon,
  TimerIcon,
  TriangleAlertIcon,
  WifiIcon,
  WifiOffIcon,
} from "lucide-react"
import { toast } from "sonner"

import { OrderStatusIcon } from "@/components/order-status-icon"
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
import { useNotificationSounds } from "@/hooks/use-notification-sounds"
import { usePersistentBoolean } from "@/hooks/use-persistent-boolean"
import { usePersistentTab } from "@/hooks/use-persistent-tab"
import { useWakeLock } from "@/hooks/use-wake-lock"
import { API_BASE_URL } from "@/lib/api-base"
import { jalapenoChipClass } from "@/lib/chips"
import {
  buildKitchenCards,
  isKitchenCardDelayed,
  type KitchenBoardCard,
} from "@/lib/kitchen-board"
import { playNotificationSound } from "@/lib/notifications"
import {
  transitionKitchenItem,
  transitionRound,
} from "@/lib/order-actions"
import {
  orderLabel,
  ROUND_STATUS_LABELS,
  type KitchenRound,
  type OrderItem,
  type RoundStatus,
} from "@/lib/orders"
import { cn } from "cn"

import { KitchenRoundCard } from "./kitchen-round-card"
import { KITCHEN_SOUND_KEY } from "./kitchen-sound-toggle"

const COLUMNS = ["PENDING", "PREPARING", "READY"] as const
type KitchenColumn = (typeof COLUMNS)[number]

const COLUMN_HINTS: Record<KitchenColumn, string> = {
  PENDING: "Comandas enviadas y sin empezar.",
  PREPARING: "En cocina. Al empezar se descuenta el inventario.",
  READY: "Listas para recoger.",
}

/** Etiquetas cortas para las tabs del tablero en vertical. */
const COLUMN_TAB_LABELS: Record<KitchenColumn, string> = {
  PENDING: "Pendientes",
  PREPARING: "Preparación",
  READY: "Listas",
}

/** La columna de listas usa la campana de entrega, no el plato del estado. */
function ColumnIcon({
  status,
  className,
}: {
  status: RoundStatus
  className?: string
}) {
  if (status === "READY") {
    return <ConciergeBellIcon className={className} data-icon="inline-start" />
  }

  return <OrderStatusIcon status={status} className={className} />
}

function ColumnCount({ count }: { count: number }) {
  return (
    <span className="flex size-5 shrink-0 items-center justify-center rounded-full border bg-background text-[10px] font-semibold tabular-nums">
      {count}
    </span>
  )
}

export function KitchenView({
  rounds,
  canWork,
  suggestedByDefault = true,
  serverNow,
  queueMinutes,
  manualPrepMinutes,
  fallbackPrepMinutes,
}: {
  rounds: KitchenRound[]
  canWork: boolean
  /** Preferencia guardada del negocio para ordenar por urgencia. */
  suggestedByDefault?: boolean
  /** Hora del render del servidor, para que la hidratación coincida. */
  serverNow: string
  /** Minutos máximos de espera en cola antes de empezar. */
  queueMinutes: number
  /** Tiempo manual del negocio; techo del rango cuando el estimado es menor. */
  manualPrepMinutes: number
  /** Respaldo para artículos sin tiempo propio. */
  fallbackPrepMinutes: number
}) {
  useWakeLock()
  useNotificationSounds()
  const router = useRouter()
  const [pendingAction, setPendingAction] = React.useState<string | null>(null)
  const [pendingGroupKey, setPendingGroupKey] = React.useState<string | null>(
    null
  )
  const [cancelTarget, setCancelTarget] =
    React.useState<KitchenBoardCard | null>(null)
  const [connected, setConnected] = React.useState(false)
  const [sound] = usePersistentBoolean(KITCHEN_SOUND_KEY, true)
  const [onlyDelayed, setOnlyDelayed] = React.useState(false)
  const [suggested, setSuggested] = React.useState(suggestedByDefault)
  const [now, setNow] = React.useState(() => new Date(serverNow).getTime())
  const [activeStatus, setActiveStatus] = usePersistentTab(
    "kitchen-status",
    COLUMNS,
    "PENDING"
  )
  const knownRounds = React.useRef<Set<string> | null>(null)

  // Aviso sonoro solo cuando entra una comanda nueva al tablero.
  React.useEffect(() => {
    const current = new Set(rounds.map((round) => round.id))

    if (knownRounds.current === null) {
      knownRounds.current = current
      return
    }

    const hasNew = rounds.some((round) => !knownRounds.current!.has(round.id))
    knownRounds.current = current

    if (hasNew && sound) playNotificationSound("order")
  }, [rounds, sound])

  // Las cuentas regresivas necesitan segundos; el tablero repinta cada segundo.
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000)

    return () => window.clearInterval(timer)
  }, [])

  // Tiempo real por SSE; si la conexión falla se cae a sondeo periódico.
  React.useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") {
      return
    }

    let timer: ReturnType<typeof setTimeout> | null = null

    const scheduleRefresh = () => {
      if (timer) return

      timer = setTimeout(() => {
        timer = null

        if (document.hidden) return

        router.refresh()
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
      if (document.hidden) return

      router.refresh()
    }, 15_000)

    return () => clearInterval(timer)
  }, [connected, router])

  const cards = React.useMemo(
    () =>
      buildKitchenCards(rounds, {
        manualPrepMinutes,
        fallbackPrepMinutes,
      }),
    [fallbackPrepMinutes, manualPrepMinutes, rounds]
  )

  const delayedCount = cards.filter((card) =>
    isKitchenCardDelayed(card, now, queueMinutes)
  ).length

  const cardsFor = (column: KitchenColumn) =>
    cards
      .filter(
        (card) =>
          card.column === column &&
          (!onlyDelayed || isKitchenCardDelayed(card, now, queueMinutes))
      )
      .sort((left, right) => {
        if (suggested) {
          const rank =
            (left.round.suggestedRank ?? 999) -
            (right.round.suggestedRank ?? 999)

          if (rank !== 0) return rank
        }

        return (
          new Date(left.round.sentAt ?? left.round.createdAt).getTime() -
          new Date(right.round.sentAt ?? right.round.createdAt).getTime()
        )
      })

  const topSuggestion = suggested
    ? rounds
        .filter((round) => round.suggestedRank !== null)
        .sort(
          (left, right) =>
            (left.suggestedRank ?? 0) - (right.suggestedRank ?? 0)
        )[0] ?? null
    : null
  const topSuggestionCard = topSuggestion
    ? cards.find(
        (card) =>
          card.round.id === topSuggestion.id &&
          (card.kind === "pending" || card.kind === "preparing")
      ) ?? null
    : null

  async function runRoundAction(
    card: KitchenBoardCard,
    status: RoundStatus,
    partial = false
  ) {
    setPendingAction(card.key)

    try {
      const result = await transitionRound(
        card.round.order.id,
        card.round.id,
        status,
        { partial }
      )

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo actualizar la comanda")
        return
      }

      const warnings = result.data?.warnings ?? []
      if (warnings.length > 0) {
        toast.warning(
          `Stock insuficiente: ${warnings
            .map((warning) => warning.name)
            .join(", ")}`
        )
      }

      toast.success(
        `${orderLabel(card.round.order)} · ${ROUND_STATUS_LABELS[status]}`
      )
      router.refresh()
    } catch {
      toast.error("No se pudo actualizar la comanda")
    } finally {
      setPendingAction(null)
    }
  }

  async function toggleItems(
    card: KitchenBoardCard,
    groupKey: string,
    items: OrderItem[],
    status: "READY" | "PREPARING"
  ) {
    if (items.length === 0) return

    setPendingGroupKey(`${card.key}:${groupKey}`)

    const units = items.reduce((sum, item) => sum + item.quantity, 0)
    let failed = false

    try {
      for (const item of items) {
        const result = await transitionKitchenItem(item.id, status)

        if (!result.ok) {
          failed = true
          toast.error(
            result.message ??
              (status === "READY"
                ? "No se pudo marcar el artículo"
                : "No se pudo devolver el artículo a preparación")
          )
          break
        }
      }

      if (!failed) {
        toast.success(
          status === "READY"
            ? `${units} unidad${units === 1 ? "" : "es"} lista${
                units === 1 ? "" : "s"
              }`
            : `${units} unidad${units === 1 ? "" : "es"} devuelta${
                units === 1 ? "" : "s"
              } a preparación`
        )
      }
      router.refresh()
    } catch {
      toast.error(
        status === "READY"
          ? "No se pudo marcar el artículo"
          : "No se pudo devolver el artículo a preparación"
      )
      router.refresh()
    } finally {
      setPendingGroupKey(null)
    }
  }

  return (
    <div className="@container/main flex flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className={jalapenoChipClass(suggested)}
            aria-pressed={suggested}
            title={
              suggested
                ? "Ordenando por urgencia; cambia a orden de llegada"
                : "Ordenando por llegada; cambia a orden sugerido"
            }
            onClick={() => setSuggested((value) => !value)}
          >
            <ListOrderedIcon />
            Sugerido
          </Button>
          <Button
            variant="outline"
            size="sm"
            className={jalapenoChipClass(onlyDelayed)}
            aria-pressed={onlyDelayed}
            onClick={() => setOnlyDelayed((value) => !value)}
          >
            <TimerIcon />
            Demoradas
            {delayedCount > 0 ? (
              <span
                className={cn(
                  "rounded-full px-1.5 text-[10px] font-semibold tabular-nums",
                  onlyDelayed
                    ? "bg-chart-2/15 text-chart-2"
                    : "bg-destructive/15 text-destructive"
                )}
              >
                {delayedCount}
              </span>
            ) : null}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className={jalapenoChipClass(false)}
            onClick={() => router.refresh()}
            aria-label="Actualizar"
          >
            <RefreshCwIcon />
            Actualizar
          </Button>
        </div>

        <Badge
          variant={connected ? "success" : "outline"}
          className="ml-auto gap-1.5"
          aria-live="polite"
        >
          {connected ? (
            <WifiIcon data-icon="inline-start" />
          ) : (
            <WifiOffIcon data-icon="inline-start" />
          )}
          <span>{connected ? "Tiempo real" : "Sondeo cada 15 s"}</span>
        </Badge>
      </div>

      {topSuggestion ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/40 bg-primary/5 p-3 text-sm">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <SparklesIcon className="size-4 shrink-0 text-primary" />
            <span className="font-medium">
              Empezar por {orderLabel(topSuggestion.order)}
            </span>
            <span className="text-muted-foreground">
              · {topSuggestion.reasons[0] ?? "revisa la cola de cocina"}
            </span>
          </div>
          {canWork && topSuggestionCard ? (
            <Button
              type="button"
              size="sm"
              variant={
                topSuggestionCard.kind === "preparing"
                  ? "outline"
                  : "default"
              }
              disabled={
                pendingAction === topSuggestionCard.key ||
                (topSuggestionCard.kind === "preparing" &&
                  topSuggestionCard.readyCount === 0)
              }
              title={
                topSuggestionCard.kind === "preparing" &&
                topSuggestionCard.readyCount === 0
                  ? "Marca al menos un artículo como listo"
                  : undefined
              }
              onClick={() => {
                if (topSuggestionCard.kind === "pending") {
                  void runRoundAction(topSuggestionCard, "PREPARING")
                } else {
                  void runRoundAction(topSuggestionCard, "READY", true)
                }
              }}
            >
              {pendingAction === topSuggestionCard.key ? (
                <Loader2Icon className="animate-spin" />
              ) : null}
              {topSuggestionCard.kind === "pending" ? "Empezar" : "Lista"}
            </Button>
          ) : null}
        </div>
      ) : null}

      <div
        role="group"
        aria-label="Estado de las comandas"
        className="hidden grid-cols-3 gap-1 rounded-lg bg-muted p-1 max-lg:portrait:grid"
      >
        {COLUMNS.map((status) => {
          const count = cardsFor(status).length
          const active = activeStatus === status

          return (
            <button
              key={status}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveStatus(status)}
              className={cn(
                "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-md px-1.5 py-1 text-[10px] font-medium leading-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                active
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span className="flex items-center gap-1">
                <ColumnIcon status={status} className="size-4 shrink-0" />
                <span
                  className={cn(
                    "flex size-5 items-center justify-center rounded-full border text-[10px] font-semibold tabular-nums",
                    active
                      ? "border-primary/20 bg-primary/10 text-primary"
                      : "border-border bg-background/70 text-muted-foreground"
                  )}
                >
                  {count}
                </span>
              </span>
              <span className="max-w-full truncate">
                {COLUMN_TAB_LABELS[status]}
              </span>
            </button>
          )
        })}
      </div>

      <div className="grid gap-3 max-lg:landscape:grid-cols-[repeat(3,minmax(17rem,1fr))] max-lg:landscape:overflow-x-auto max-lg:landscape:pb-1 lg:grid-cols-3">
        {COLUMNS.map((status) => {
          const columnCards = cardsFor(status)

          return (
            <section
              key={status}
              className={cn(
                "flex flex-col gap-3 rounded-xl border bg-muted/20 p-3",
                status !== activeStatus && "max-lg:portrait:hidden"
              )}
            >
              <header className="flex items-center justify-between">
                <div>
                  <h3 className="flex items-center gap-1.5 font-medium">
                    <ColumnIcon status={status} className="size-4" />
                    {ROUND_STATUS_LABELS[status]}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {COLUMN_HINTS[status]}
                  </p>
                </div>
                <ColumnCount count={columnCards.length} />
              </header>

              {columnCards.length === 0 ? (
                <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Sin comandas.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {columnCards.map((card) => (
                    <KitchenRoundCard
                      key={card.key}
                      card={card}
                      now={now}
                      queueMinutes={queueMinutes}
                      canWork={canWork}
                      busyAction={pendingAction}
                      busyGroupKey={pendingGroupKey}
                      onStart={(target) =>
                        void runRoundAction(target, "PREPARING")
                      }
                      onReady={(target) =>
                        void runRoundAction(target, "READY", true)
                      }
                      onPickup={(target) =>
                        void runRoundAction(target, "PICKED_UP", true)
                      }
                      onCancel={setCancelTarget}
                      onToggleItems={(target, groupKey, items, status) =>
                        void toggleItems(target, groupKey, items, status)
                      }
                    />
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>

      {!canWork ? (
        <p className="text-xs text-muted-foreground">
          Puedes consultar el tablero, pero solo cocina o administración pueden
          cambiar el estado de las comandas.
        </p>
      ) : null}

      <AlertDialog
        open={cancelTarget !== null}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null)
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive">
              <TriangleAlertIcon />
            </AlertDialogMedia>
            <AlertDialogTitle>¿Cancelar esta ronda?</AlertDialogTitle>
            <AlertDialogDescription>
              {cancelTarget
                ? `Se anularán los artículos de ${orderLabel(
                    cancelTarget.round.order
                  )} y la ronda dejará de aparecer en cocina.`
                : "Se anularán los artículos de la ronda."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Conservar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (!cancelTarget) return
                const target = cancelTarget
                setCancelTarget(null)
                void runRoundAction(target, "CANCELLED")
              }}
            >
              Cancelar ronda
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
