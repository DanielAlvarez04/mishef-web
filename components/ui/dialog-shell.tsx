"use client"

import * as React from "react"

import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

/**
 * Envoltorio de diálogo reutilizable.
 *
 * En modo normal abre un `Dialog`; en modo `embedded` solo pinta el contenido
 * para poder anidarlo dentro de otro diálogo sin abrir una segunda capa.
 */
export function DialogShell({
  embedded = false,
  open,
  onOpenChange,
  className,
  children,
}: {
  embedded?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  className?: string
  children: React.ReactNode
}) {
  if (embedded) {
    return (
      <div className={cn("flex min-h-0 flex-1 flex-col", className)}>
        {children}
      </div>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        mobile="full"
        className={cn(
          "flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0! sm:max-w-lg",
          className
        )}
      >
        {children}
      </DialogContent>
    </Dialog>
  )
}
