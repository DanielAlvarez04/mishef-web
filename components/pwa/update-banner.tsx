"use client"

import { Button } from "@/components/ui/button"

/**
 * Aviso fijo de versión nueva.
 *
 * Es un `role="status"` (anuncio educado, sin robar el foco) y no bloquea la
 * app: el usuario puede seguir trabajando y actualizar cuando quiera.
 */
export function UpdateBanner({
  onUpdate,
  onDismiss,
}: {
  onUpdate: () => void | Promise<void>
  onDismiss: () => void
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-[60] border-t bg-card px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-12px_24px_-16px_rgba(0,0,0,0.35)]">
      <div className="mx-auto flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="text-sm font-medium text-card-foreground"
        >
          Hay una nueva versión disponible.
        </p>

        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onDismiss}>
            Ahora no
          </Button>
          <Button type="button" size="sm" onClick={() => void onUpdate()}>
            Actualizar
          </Button>
        </div>
      </div>
    </div>
  )
}
