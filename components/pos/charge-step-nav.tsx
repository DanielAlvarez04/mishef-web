"use client"

import * as React from "react"
import type { LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

export interface ChargeStepItem {
  id: string
  label: string
  icon: LucideIcon
}

/**
 * Barra de pasos del cobro: iconos, etiquetas y progreso.
 *
 * La usan el cobro de una cuenta y el cobro de «Todo junto» para que ambos
 * flujos se vean y se comporten igual.
 */
export function ChargeStepNav({
  steps,
  activeId,
  onSelect,
  canSelect,
  ariaLabel = "Progreso del cobro",
}: {
  steps: ChargeStepItem[]
  activeId: string
  onSelect: (id: string) => void
  canSelect?: (id: string) => boolean
  ariaLabel?: string
}) {
  const activeIndex = Math.max(
    0,
    steps.findIndex((entry) => entry.id === activeId)
  )

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-1">
        {steps.map((entry, index) => {
          const Icon = entry.icon
          const active = entry.id === activeId
          const done = index < activeIndex
          const disabled = canSelect ? !canSelect(entry.id) : false

          return (
            <button
              key={entry.id}
              type="button"
              disabled={disabled}
              aria-current={active ? "step" : undefined}
              onClick={() => onSelect(entry.id)}
              className={cn(
                "flex flex-1 flex-col items-center gap-1 rounded-md px-1 py-1 text-[11px] transition-colors",
                active
                  ? "font-medium text-primary"
                  : done
                    ? "text-primary/80"
                    : "text-muted-foreground",
                disabled && "opacity-40"
              )}
            >
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-full border transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : done
                      ? "border-primary/50 bg-primary/10 text-primary"
                      : "border-border"
                )}
              >
                <Icon className="size-4" />
              </span>
              {entry.label}
            </button>
          )
        })}
      </div>

      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label={ariaLabel}
        aria-valuemin={1}
        aria-valuemax={steps.length}
        aria-valuenow={activeIndex + 1}
      >
        <div
          className="h-full rounded-full bg-primary transition-all duration-300"
          style={{
            width: `${((activeIndex + 1) / steps.length) * 100}%`,
          }}
        />
      </div>
    </div>
  )
}
