"use client"

import * as React from "react"
import { ClockIcon, FlagIcon, Loader2Icon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  kitchenCardTimer,
  kitchenEstimateLabel,
  type KitchenBoardCard,
  type KitchenTimerTone,
} from "@/lib/kitchen-board"
import { orderLabel, ticketCode, type OrderItem } from "@/lib/orders"
import { cn } from "cn"

const TIMER_TONE: Record<KitchenTimerTone, string> = {
  amber:
    "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  success:
    "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  secondary: "border-border bg-muted/40 text-muted-foreground",
  destructive:
    "border-destructive/50 bg-destructive/10 text-destructive",
}

const PENDING_ITEM_STATUSES = new Set(["PENDING", "PREPARING"])

interface ItemGroup {
  key: string
  itemName: string
  variantName: string | null
  items: OrderItem[]
  total: number
}

function groupItems(items: OrderItem[]): ItemGroup[] {
  const groups = new Map<string, ItemGroup>()

  for (const item of items) {
    const key = `${item.itemId}:${item.itemVariantId ?? ""}`
    const current = groups.get(key)

    if (current) {
      current.items.push(item)
      current.total += item.quantity
      continue
    }

    groups.set(key, {
      key,
      itemName: item.itemName,
      variantName: item.variantName,
      items: [item],
      total: item.quantity,
    })
  }

  return [...groups.values()]
}

function optionNames(item: OrderItem) {
  const options = item.options.map(
    (option) => option.kitchenLabel ?? option.optionName
  )
  const extras = item.extras.map((extra) => extra.extraName)

  return [...options, ...extras]
}

function itemChecked(item: OrderItem) {
  return (
    item.kitchenStatus === "READY" ||
    item.kitchenStatus === "PICKED_UP" ||
    item.kitchenStatus === "DELIVERED"
  )
}

function itemPending(item: OrderItem) {
  return (
    item.kitchenStatus == null ||
    PENDING_ITEM_STATUSES.has(item.kitchenStatus)
  )
}

function itemHasDetails(item: OrderItem) {
  return (
    item.options.length > 0 ||
    item.extras.length > 0 ||
    item.exclusions.length > 0 ||
    Boolean(item.notes)
  )
}

function GroupCheckbox({
  items,
  column,
  canWork,
  busy,
  onToggle,
}: {
  items: OrderItem[]
  column: KitchenBoardCard["column"]
  canWork: boolean
  busy: boolean
  onToggle: (items: OrderItem[]) => void
}) {
  if (column !== "PREPARING" || !canWork || items.length === 0) return null

  const pending = items.filter(itemPending)
  const checked = items.filter(itemChecked).length
  const allChecked = checked === items.length
  const indeterminate = checked > 0 && !allChecked
  const units = items.reduce((sum, item) => sum + item.quantity, 0)

  return (
    <Checkbox
      className="mt-0.5"
      checked={allChecked}
      indeterminate={indeterminate}
      disabled={busy || pending.length === 0}
      aria-label={`Marcar ${units} unidad(es) sin opciones como listas`}
      title={`Marcar ${units} unidad(es) sin opciones como listas`}
      onCheckedChange={() => {
        if (pending.length > 0) onToggle(pending)
      }}
    />
  )
}

function ItemCheckbox({
  item,
  column,
  canWork,
  busy,
  onToggle,
}: {
  item: OrderItem
  column: KitchenBoardCard["column"]
  canWork: boolean
  busy: boolean
  onToggle: (item: OrderItem) => void
}) {
  if (column !== "PREPARING" || !canWork) return null

  const checked = itemChecked(item)
  const pending = itemPending(item)

  return (
    <Checkbox
      className="mt-0.5"
      checked={checked}
      disabled={busy || !pending}
      aria-label={`Marcar ${item.quantity}x ${item.itemName} como listo`}
      onCheckedChange={() => {
        if (!checked && pending) onToggle(item)
      }}
    />
  )
}

function ItemLine({
  item,
  column,
  canWork,
  busy,
  onToggle,
}: {
  item: OrderItem
  column: KitchenBoardCard["column"]
  canWork: boolean
  busy: boolean
  onToggle: (item: OrderItem) => void
}) {
  const checked = itemChecked(item)
  const showCheckbox = column === "PREPARING" && canWork
  const exclusions = item.exclusions.map(
    (exclusion) => exclusion.ingredient.name
  )
  const withOptions = optionNames(item)

  return (
    <li className={cn("flex flex-col gap-0.5", checked && "opacity-60")}>
      <div className="flex min-w-0 items-start gap-2">
        {showCheckbox ? (
          <ItemCheckbox
            item={item}
            column={column}
            canWork={canWork}
            busy={busy}
            onToggle={onToggle}
          />
        ) : null}

        <div className="min-w-0 flex-1 text-xs text-muted-foreground">
          <p className="min-w-0 break-words">
            <span className="font-medium tabular-nums">
              {item.quantity}x
            </span>{" "}
            {exclusions.length > 0 ? (
              <>
                <span className="font-medium">Sin:</span>{" "}
                {exclusions.join(", ")}
              </>
            ) : withOptions.length > 0 ? (
              <>
                <span className="font-medium">Con:</span>{" "}
                {withOptions.join(", ")}
              </>
            ) : null}
            {item.guestName ? (
              <span className="ml-1.5 rounded-full border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                {item.guestName}
              </span>
            ) : null}
          </p>

          {exclusions.length > 0 && withOptions.length > 0 ? (
            <p className="min-w-0 break-words pl-4 text-muted-foreground">
              <span className="font-medium">Con:</span>{" "}
              {withOptions.join(", ")}
            </p>
          ) : null}

          {item.notes ? (
            <p className="min-w-0 break-words pl-4 italic text-muted-foreground">
              “{item.notes}”
            </p>
          ) : null}
        </div>
      </div>
    </li>
  )
}

export function KitchenRoundCard({
  card,
  now,
  queueMinutes,
  canWork,
  busyAction,
  busyItemId,
  busyGroupKey,
  onStart,
  onReady,
  onPickup,
  onCancel,
  onToggleItem,
  onToggleItems,
}: {
  card: KitchenBoardCard
  now: number
  queueMinutes: number
  canWork: boolean
  busyAction: string | null
  busyItemId: string | null
  busyGroupKey: string | null
  onStart: (card: KitchenBoardCard) => void
  onReady: (card: KitchenBoardCard) => void
  onPickup: (card: KitchenBoardCard) => void
  onCancel: (card: KitchenBoardCard) => void
  onToggleItem: (card: KitchenBoardCard, item: OrderItem) => void
  onToggleItems: (
    card: KitchenBoardCard,
    groupKey: string,
    items: OrderItem[]
  ) => void
}) {
  const timer = kitchenCardTimer(card, now, queueMinutes)
  const groups = groupItems(card.items)
  const busy = busyAction?.startsWith(`${card.round.id}:`) ?? false
  const isClone = card.kind === "preparing-clone"

  return (
    <li className="flex flex-col gap-2 rounded-xl border bg-card p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <p className="min-w-0 truncate font-medium">
            {orderLabel(card.round.order)}
          </p>
          {card.round.order.ticketNumber ? (
            <Badge variant="secondary" size="sm" className="tabular-nums">
              {ticketCode(card.round.order.ticketNumber)}
            </Badge>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isClone ? (
            <span
              className="flex size-5 items-center justify-center text-amber-600 dark:text-amber-400"
              title="Pendientes de una ronda ya marcada lista"
              aria-label="Pendientes de una ronda ya marcada lista"
            >
              <FlagIcon className="size-3.5" />
            </span>
          ) : null}
          <Badge
            variant="outline"
            className={cn(
              "shrink-0 border font-semibold tabular-nums",
              TIMER_TONE[timer.tone]
            )}
            title={timer.title}
            suppressHydrationWarning
          >
            {timer.label}
          </Badge>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <ClockIcon className="size-3.5" />
        <span>{kitchenEstimateLabel(card)}</span>
        {isClone ? (
          <Badge variant="outline" size="sm">
            Solo pendientes
          </Badge>
        ) : null}
      </div>

      <ul className="flex flex-col gap-1.5">
        {groups.map((group) => {
          const detailItems = group.items.filter(itemHasDetails)
          const plainItems = group.items.filter(
            (item) => !itemHasDetails(item)
          )
          const groupBusy = busyGroupKey === `${card.key}:${group.key}`

          return (
            <li key={group.key} className="flex flex-col gap-1">
              <div className="flex items-start gap-2">
                {plainItems.length > 0 ? (
                  <GroupCheckbox
                    items={plainItems}
                    column={card.column}
                    canWork={canWork}
                    busy={groupBusy}
                    onToggle={(items) =>
                      onToggleItems(card, group.key, items)
                    }
                  />
                ) : null}
                <p className="text-sm font-medium">
                  {group.total}x {group.itemName}
                  {group.variantName ? (
                    <span className="font-normal text-muted-foreground">
                      {" "}
                      · {group.variantName}
                    </span>
                  ) : null}
                </p>
              </div>

              {detailItems.length > 0 ? (
                <ul className="flex flex-col gap-0.5 pl-1.5">
                  {detailItems.map((item) => (
                    <ItemLine
                      key={item.id}
                      item={item}
                      column={card.column}
                      canWork={canWork}
                      busy={busyItemId === item.id}
                      onToggle={(target) => onToggleItem(card, target)}
                    />
                  ))}
                </ul>
              ) : null}
            </li>
          )
        })}
      </ul>

      {canWork && !isClone ? (
        <div className="flex flex-wrap justify-end gap-2">
          {card.kind === "pending" ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={busy}
                onClick={() => onCancel(card)}
              >
                {busy ? <Loader2Icon className="animate-spin" /> : null}
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => onStart(card)}
              >
                {busy ? <Loader2Icon className="animate-spin" /> : null}
                Empezar
              </Button>
            </>
          ) : null}

          {card.kind === "preparing" ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={busy}
                onClick={() => onCancel(card)}
              >
                {busy ? <Loader2Icon className="animate-spin" /> : null}
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={busy || card.readyCount === 0}
                title={
                  card.readyCount === 0
                    ? "Marca al menos un artículo como listo"
                    : undefined
                }
                onClick={() => onReady(card)}
              >
                {busy ? <Loader2Icon className="animate-spin" /> : null}
                Lista
              </Button>
            </>
          ) : null}

          {card.kind === "ready" ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={busy}
                onClick={() => onCancel(card)}
              >
                {busy ? <Loader2Icon className="animate-spin" /> : null}
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="success"
                disabled={busy || card.readyCount === 0}
                onClick={() => onPickup(card)}
              >
                {busy ? <Loader2Icon className="animate-spin" /> : null}
                Recogido
              </Button>
            </>
          ) : null}
        </div>
      ) : null}

      {isClone ? (
        <p className="text-right text-[11px] text-muted-foreground">
          Ronda marcada lista · pendientes en preparación
        </p>
      ) : null}
    </li>
  )
}
