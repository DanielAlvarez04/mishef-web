"use client"

import { CheckIcon, Loader2Icon } from "lucide-react"

import type { AutoSaveStatus } from "@/hooks/use-auto-save"

/** Indicador pequeño para el header de una card con autosave. */
export function AutoSaveIndicator({ status }: { status: AutoSaveStatus }) {
  return (
    <span
      aria-live="polite"
      className="flex items-center gap-1 text-xs text-muted-foreground"
    >
      {status === "saving" ? (
        <>
          <Loader2Icon className="size-3 animate-spin" />
          Guardando…
        </>
      ) : status === "saved" ? (
        <>
          <CheckIcon className="size-3 text-emerald-600 dark:text-emerald-400" />
          Guardado
        </>
      ) : null}
    </span>
  )
}
