"use client"

import * as React from "react"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"

import { createSupplier } from "@/app/(app)/suppliers/actions"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import type { Supplier } from "@/lib/purchases"

export function QuickSupplierDialog({
  open,
  onOpenChange,
  defaultName,
  detectedName,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultName: string
  detectedName?: string
  onCreated: (supplier: Supplier) => void
}) {
  const [name, setName] = React.useState(defaultName)
  const [alias, setAlias] = React.useState(detectedName ?? "")
  const [pending, startTransition] = React.useTransition()

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = name.trim()

    if (!trimmed) {
      toast.error("Escribe el nombre del proveedor")
      return
    }

    startTransition(async () => {
      const result = await createSupplier({
        name: trimmed,
        aliases:
          alias.trim() && alias.trim() !== trimmed ? [alias.trim()] : [],
      })

      if (!result.ok || !result.data) {
        toast.error(result.message ?? "No se pudo crear el proveedor")
        return
      }

      toast.success("Proveedor creado")
      onCreated(result.data)
      onOpenChange(false)
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm" mobile="full">
        <DialogHeader>
          <DialogTitle>Nuevo proveedor</DialogTitle>
          <DialogDescription>
            Se usará para aprender los nombres de los productos de sus tickets.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor="quick-supplier-name" required>
              Nombre
            </FieldLabel>
            <Input
              id="quick-supplier-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ej. Bodega Aurrera"
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="quick-supplier-alias">
              Nombre en el ticket
            </FieldLabel>
            <Input
              id="quick-supplier-alias"
              value={alias}
              onChange={(event) => setAlias(event.target.value)}
              placeholder="Ej. BODEGA AURRERA"
            />
            <FieldDescription>
              Se guardará como alias para reconocerlo en próximos tickets.
            </FieldDescription>
          </Field>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2Icon className="animate-spin" /> : null}
              Crear proveedor
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
