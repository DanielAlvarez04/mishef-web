"use client"

import { useState } from "react"
import { CircleHelpIcon } from "lucide-react"
import { cn } from "cn"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

/**
 * Icono de pregunta con tooltip, para explicar un campo o el contenido de una
 * columna sin ocupar espacio en el formulario.
 *
 * Se renderiza como `<span>` (no como botón) para poder anidarse dentro de
 * botones y etiquetas sin HTML inválido ni mensajes de anidamiento de React. El
 * texto queda asociado por `aria-describedby`, así que también se anuncia al
 * enfocar con el teclado.
 *
 * El hover lo controlamos aquí, no con el temporizador de Base UI: así el
 * tooltip no aparece solo cuando un paso cambia y el icono queda debajo del
 * cursor. En táctil abre con toque y se cierra al tocar fuera.
 */
export function InfoHint({
  text,
  className,
}: {
  /** Texto que se muestra dentro del tooltip. */
  text: string
  className?: string
}) {
  const [open, setOpen] = useState(false)

  return (
    <Tooltip
      open={open}
      onOpenChange={(nextOpen, details) => {
        // El hover propio se maneja con pointermove/pointerleave. Cancelamos el
        // hover interno de Base UI para evitar aperturas automáticas al cambiar
        // de paso.
        if (details.reason === "trigger-hover") {
          details.cancel()
          return
        }

        setOpen(nextOpen)
      }}
    >
      <TooltipTrigger
        render={<span />}
        tabIndex={0}
        closeOnClick={false}
        aria-label="Más información"
        onPointerMove={(event) => {
          // Solo ratón: en táctil no debe abrirse al arrastrar o hacer scroll.
          if (event.pointerType === "mouse") setOpen(true)
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setOpen(false)
        }}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          setOpen(true)
        }}
        onKeyDown={(event) => {
          event.stopPropagation()

          if (event.key === "Escape") {
            setOpen(false)
          }

          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            setOpen(true)
          }
        }}
        className={cn(
          "inline-flex size-5 shrink-0 cursor-help items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
          className
        )}
      >
        <CircleHelpIcon className="size-3.5" aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  )
}
