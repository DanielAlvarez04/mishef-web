"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import type { ActionResult } from "@/lib/server-api"

export type AutoSaveStatus = "idle" | "saving" | "saved"

/**
 * Estado compartido para guardados automáticos.
 *
 * Varias tarjetas pueden guardar campos distintos al mismo tiempo; el contador
 * evita que el primer guardado oculte el estado del segundo.
 */
export function useAutoSave() {
  const [status, setStatus] = useState<AutoSaveStatus>("idle")
  const [error, setError] = useState<string | null>(null)
  const pending = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])

  const run = useCallback(
    async <T,>(action: () => Promise<ActionResult<T>>): Promise<boolean> => {
      if (pending.current === 0 && timer.current) {
        clearTimeout(timer.current)
        timer.current = null
      }

      pending.current += 1
      setStatus("saving")
      setError(null)

      try {
        const result = await action()
        pending.current -= 1

        if (!result.ok) {
          if (pending.current === 0) setStatus("idle")
          setError(result.message ?? "No pudimos guardar los cambios")
          return false
        }

        if (pending.current === 0) {
          setStatus("saved")
          timer.current = setTimeout(() => setStatus("idle"), 2500)
        }

        return true
      } catch {
        pending.current -= 1
        if (pending.current === 0) setStatus("idle")
        setError("No pudimos guardar los cambios")
        return false
      }
    },
    []
  )

  return { status, error, run, setError }
}
