"use client"

import { BellIcon, BellOffIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { usePersistentBoolean } from "@/hooks/use-persistent-boolean"
import { unlockNotificationAudio } from "@/lib/notifications"

/** Clave compartida entre el header y el tablero de cocina. */
export const KITCHEN_SOUND_KEY = "kitchen-sound-enabled"

/**
 * Interruptor de avisos de cocina.
 *
 * Vive en el header (a la izquierda del selector de tema) para que el sonido
 * se pueda silenciar sin entrar al tablero. La preferencia se comparte con
 * `KitchenView` mediante `usePersistentBoolean`, incluida la sincronización
 * entre pestañas por el evento `storage`.
 */
export function KitchenSoundToggle() {
  const [enabled, setEnabled] = usePersistentBoolean(KITCHEN_SOUND_KEY, true)

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="sm:w-auto sm:gap-1.5 sm:px-2.5"
      aria-pressed={enabled}
      title={enabled ? "Silenciar avisos de cocina" : "Activar avisos de cocina"}
      aria-label={
        enabled ? "Silenciar avisos de cocina" : "Activar avisos de cocina"
      }
      onClick={() => {
        // El clic también desbloquea el audio para la siguiente comanda.
        unlockNotificationAudio()
        setEnabled((current) => !current)
      }}
    >
      {enabled ? (
        <BellIcon className="size-4" />
      ) : (
        <BellOffIcon className="size-4" />
      )}
      <span className="hidden sm:inline">
        {enabled ? "Sonido" : "Silencio"}
      </span>
    </Button>
  )
}
