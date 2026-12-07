"use client"

import { TriangleAlertIcon } from "lucide-react"

import { Button } from "@/components/ui/button"

export default function FinanceError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-10">
      <div className="flex max-w-md flex-col items-center gap-3 text-center">
        <TriangleAlertIcon className="size-6 text-destructive" />
        <h1 className="text-lg font-semibold">No se pudo cargar Finanzas</h1>
        <p className="text-sm text-muted-foreground">
          Ocurrió un error al leer los datos. Vuelve a intentarlo; si persiste,
          revisa la configuración de IA o contacta a soporte.
        </p>
        <Button type="button" onClick={reset}>
          Reintentar
        </Button>
        {error.digest ? (
          <p className="text-[11px] text-muted-foreground">
            Código: {error.digest}
          </p>
        ) : null}
      </div>
    </div>
  )
}
