import {
  formatDuration,
  type KitchenItemStatus,
  type KitchenRound,
  type OrderItem,
} from "@/lib/orders"

export type KitchenBoardColumn = "PENDING" | "PREPARING" | "READY"

export type KitchenCardKind =
  | "pending"
  | "preparing"
  | "preparing-clone"
  | "ready"

export interface KitchenBoardCard {
  key: string
  kind: KitchenCardKind
  column: KitchenBoardColumn
  round: KitchenRound
  items: OrderItem[]
  /** Estimado de la tarjeta; en un clon solo cuenta lo pendiente. */
  estimateMinutes: number
  /** Límite en el que el cronómetro pasa a destructive. */
  upperMinutes: number
  itemCount: number
  pendingCount: number
  readyCount: number
}

export type KitchenTimerTone =
  | "amber"
  | "success"
  | "secondary"
  | "destructive"

export interface KitchenCardTimer {
  label: string
  tone: KitchenTimerTone
  title: string
}

const PREPARING_ITEM_STATUSES: KitchenItemStatus[] = [
  "PENDING",
  "PREPARING",
]

/** Artículos que todavía requieren trabajo de cocina. */
export function isPendingKitchenItem(item: OrderItem) {
  return (
    item.kitchenStatus == null ||
    PREPARING_ITEM_STATUSES.includes(item.kitchenStatus)
  )
}

/** Artículos listos que aún no salen de cocina. */
export function isReadyKitchenItem(item: OrderItem) {
  return item.kitchenStatus === "READY"
}

function itemUnits(items: OrderItem[]) {
  return items.reduce((sum, item) => sum + item.quantity, 0)
}

/**
 * Reconstruye el estimado de un subconjunto de artículos con la misma regla
 * que usa la API: máximo de las líneas + 15 % por cada artículo distinto.
 */
export function estimateItemsMinutes(
  items: OrderItem[],
  fallbackMinutes: number
) {
  if (items.length === 0) return fallbackMinutes

  const lineMinutes = items.map(
    (item) => item.prepMinutes ?? fallbackMinutes
  )
  const base = Math.max(...lineMinutes)
  const distinct = Math.max(
    1,
    new Set(items.map((item) => item.itemId)).size
  )
  const estimate = base * (1 + 0.15 * (distinct - 1))

  return Math.min(180, Math.max(5, Math.round(estimate)))
}

/**
 * Margen de gracia del cronómetro.
 *
 * - Si el estimado queda por debajo del manual, el manual es el techo.
 * - Si el estimado alcanza o supera el manual, se calcula una gracia
 *   proporcional al estimado y al número de unidades.
 */
export function kitchenUpperMinutes(
  estimateMinutes: number,
  itemCount: number,
  manualPrepMinutes: number
) {
  if (estimateMinutes < manualPrepMinutes) {
    return manualPrepMinutes
  }

  const factor = 0.15 + 0.05 * Math.sqrt(Math.max(0, itemCount - 1))
  const grace = Math.max(1, Math.ceil(estimateMinutes * factor))

  return estimateMinutes + grace
}

function countdownLabel(remainingMs: number) {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  return `${minutes}:${String(seconds).padStart(2, "0")}`
}

function startedAtOf(card: KitchenBoardCard) {
  const itemStarts = card.items
    .map((item) => item.kitchenStartedAt)
    .filter((value): value is string => Boolean(value))
    .map((value) => new Date(value).getTime())

  if (itemStarts.length > 0) return Math.min(...itemStarts)

  return new Date(
    card.round.startedAt ?? card.round.sentAt ?? card.round.createdAt
  ).getTime()
}

function sentAtOf(round: KitchenRound) {
  return new Date(round.sentAt ?? round.createdAt).getTime()
}

/** Cronómetro que se pinta en la esquina de la tarjeta. */
export function kitchenCardTimer(
  card: KitchenBoardCard,
  now: number,
  queueMinutes: number
): KitchenCardTimer {
  if (card.column === "PENDING") {
    const target = sentAtOf(card.round) + queueMinutes * 60_000
    const remaining = target - now

    if (remaining > 0) {
      return {
        label: countdownLabel(remaining),
        tone: "amber",
        title: `Espera en cola: ${countdownLabel(remaining)} restantes`,
      }
    }

    return {
      label: formatDuration(Math.max(1, Math.floor((now - target) / 60_000))),
      tone: "destructive",
      title: "La ronda superó la espera máxima en cola",
    }
  }

  if (card.column === "PREPARING") {
    const start = startedAtOf(card)
    const elapsed = now - start
    const estimateMs = card.estimateMinutes * 60_000
    const upperMs = card.upperMinutes * 60_000

    if (elapsed < estimateMs) {
      const remaining = estimateMs - elapsed

      return {
        label: countdownLabel(remaining),
        tone: "success",
        title: `Preparación: ${countdownLabel(remaining)} restantes`,
      }
    }

    const minutes = Math.max(1, Math.floor(elapsed / 60_000))

    if (elapsed < upperMs) {
      return {
        label: formatDuration(minutes),
        tone: "secondary",
        title: `Preparación: ${minutes} min de ${card.upperMinutes} permitidos`,
      }
    }

    return {
      label: formatDuration(minutes),
      tone: "destructive",
      title: `La ronda superó los ${card.upperMinutes} min permitidos`,
    }
  }

  const start = new Date(card.round.readyAt ?? now).getTime()
  const minutes = Math.max(1, Math.floor((now - start) / 60_000))

  return {
    label: formatDuration(minutes),
    tone: "secondary",
    title: "Tiempo desde que la ronda está lista",
  }
}

export function isKitchenCardDelayed(
  card: KitchenBoardCard,
  now: number,
  queueMinutes: number
) {
  return kitchenCardTimer(card, now, queueMinutes).tone === "destructive"
}

/** Etiqueta de la segunda fila: `Estimado 5–10 min`. */
export function kitchenEstimateLabel(card: KitchenBoardCard) {
  if (card.upperMinutes > card.estimateMinutes) {
    return `Estimado ${card.estimateMinutes}–${card.upperMinutes} min`
  }

  return `Estimado ${card.estimateMinutes} min`
}

/**
 * Convierte las rondas en tarjetas virtuales.
 *
 * Una ronda lista con pendientes produce dos tarjetas: la de Lista con los
 * artículos listos y un clon en Preparación con los pendientes. No se duplica
 * nada en la base de datos.
 */
export function buildKitchenCards(
  rounds: KitchenRound[],
  { manualPrepMinutes, fallbackPrepMinutes }: {
    manualPrepMinutes: number
    fallbackPrepMinutes: number
  }
): KitchenBoardCard[] {
  const cards: KitchenBoardCard[] = []

  for (const round of rounds) {
    const active = round.items.filter((item) => item.kitchenStatus !== "VOID")
    const pending = active.filter(isPendingKitchenItem)
    const ready = active.filter(isReadyKitchenItem)
    // Datos anteriores al estado por artículo: una ronda READY se considera
    // lista completa aunque sus líneas no tengan `kitchenStatus`.
    const legacyReady =
      round.status === "READY" &&
      !active.some((item) => item.kitchenStatus != null)
    const readyForCard = legacyReady ? active : ready
    const pendingForClone = legacyReady ? [] : pending

    if (round.status === "PENDING") {
      const items = active
      const itemCount = itemUnits(items)

      cards.push({
        key: `${round.id}:pending`,
        kind: "pending",
        column: "PENDING",
        round,
        items,
        estimateMinutes: round.estimateMinutes,
        upperMinutes: kitchenUpperMinutes(
          round.estimateMinutes,
          itemCount,
          manualPrepMinutes
        ),
        itemCount,
        pendingCount: itemUnits(pending),
        readyCount: 0,
      })
      continue
    }

    if (round.status === "PREPARING") {
      const items = active
      const itemCount = itemUnits(items)

      cards.push({
        key: `${round.id}:preparing`,
        kind: "preparing",
        column: "PREPARING",
        round,
        items,
        estimateMinutes: round.estimateMinutes,
        upperMinutes: kitchenUpperMinutes(
          round.estimateMinutes,
          itemCount,
          manualPrepMinutes
        ),
        itemCount,
        pendingCount: itemUnits(pending),
        readyCount: itemUnits(ready),
      })
      continue
    }

    if (round.status === "READY" || round.status === "PICKED_UP") {
      if (readyForCard.length > 0) {
        const itemCount = itemUnits(readyForCard)

        cards.push({
          key: `${round.id}:ready`,
          kind: "ready",
          column: "READY",
          round,
          items: readyForCard,
          estimateMinutes: round.estimateMinutes,
          upperMinutes: kitchenUpperMinutes(
            round.estimateMinutes,
            itemCount,
            manualPrepMinutes
          ),
          itemCount,
          pendingCount: 0,
          readyCount: itemCount,
        })
      }

      if (pendingForClone.length > 0) {
        const estimateMinutes = estimateItemsMinutes(
          pendingForClone,
          fallbackPrepMinutes
        )
        const itemCount = itemUnits(pendingForClone)

        cards.push({
          key: `${round.id}:preparing-clone`,
          kind: "preparing-clone",
          column: "PREPARING",
          round,
          items: pendingForClone,
          estimateMinutes,
          upperMinutes: kitchenUpperMinutes(
            estimateMinutes,
            itemCount,
            manualPrepMinutes
          ),
          itemCount,
          pendingCount: itemCount,
          readyCount: 0,
        })
      }
    }
  }

  return cards
}
