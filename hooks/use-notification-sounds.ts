"use client"

import * as React from "react"

import { unlockNotificationAudio } from "@/lib/notifications"

/**
 * Desbloquea el audio de avisos con el primer gesto del usuario.
 *
 * Los navegadores no permiten reproducir sonidos antes de una interacción
 * (política de autoplay). El POS y la cocina montan este hook para que la
 * primera campanilla no se pierda en silencio.
 */
export function useNotificationSounds() {
  React.useEffect(() => {
    const unlock = () => unlockNotificationAudio()
    const events = ["pointerdown", "keydown", "touchstart"] as const

    for (const event of events) {
      window.addEventListener(event, unlock, { passive: true })
    }

    return () => {
      for (const event of events) {
        window.removeEventListener(event, unlock)
      }
    }
  }, [])
}
