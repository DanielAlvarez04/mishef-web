"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"

import {
  createFinanceAccount,
  createFinanceCategory,
} from "@/app/(app)/finance/actions"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  FINANCE_ACCOUNT_LABELS,
  FINANCE_GROUP_LABELS,
  type FinanceAccountType,
  type FinanceCategoryGroup,
} from "@/lib/finance"

export function FinanceAccountDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)

    startTransition(async () => {
      const result = await createFinanceAccount(form)

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo crear la cuenta")
        return
      }

      toast.success("Cuenta creada")
      onOpenChange(false)
      router.refresh()
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm" mobile="full">
        <DialogHeader>
          <DialogTitle>Nueva cuenta</DialogTitle>
          <DialogDescription>
            Caja, banco, tarjeta o monedero. El saldo inicial es opcional.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor="account-name" required>
              Nombre
            </FieldLabel>
            <Input
              id="account-name"
              name="name"
              placeholder="Ej. Banco principal"
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="account-type">Tipo</FieldLabel>
            <Select
              name="type"
              items={(Object.keys(FINANCE_ACCOUNT_LABELS) as FinanceAccountType[]).map(
                (type) => ({ value: type, label: FINANCE_ACCOUNT_LABELS[type] })
              )}
              defaultValue="BANK"
            >
              <SelectTrigger id="account-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(FINANCE_ACCOUNT_LABELS) as FinanceAccountType[]).map(
                  (type) => (
                    <SelectItem key={type} value={type}>
                      {FINANCE_ACCOUNT_LABELS[type]}
                    </SelectItem>
                  )
                )}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="account-opening">Saldo inicial</FieldLabel>
            <Input
              id="account-opening"
              name="openingBalance"
              type="number"
              step="0.01"
              placeholder="0.00"
            />
            <FieldDescription>
              Saldo con el que abre la cuenta. No genera un movimiento.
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
              Crear cuenta
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function FinanceCategoryDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)

    startTransition(async () => {
      const result = await createFinanceCategory(form)

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo crear la categoría")
        return
      }

      toast.success("Categoría creada")
      onOpenChange(false)
      router.refresh()
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm" mobile="full">
        <DialogHeader>
          <DialogTitle>Nueva categoría</DialogTitle>
          <DialogDescription>
            Clasifica los gastos para que la utilidad y los reportes sean
            comparables.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor="category-name" required>
              Nombre
            </FieldLabel>
            <Input
              id="category-name"
              name="name"
              placeholder="Ej. Publicidad"
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="category-group">Grupo</FieldLabel>
            <Select
              name="group"
              items={(Object.keys(FINANCE_GROUP_LABELS) as FinanceCategoryGroup[]).map(
                (group) => ({ value: group, label: FINANCE_GROUP_LABELS[group] })
              )}
              defaultValue="OPEX"
            >
              <SelectTrigger id="category-group">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(FINANCE_GROUP_LABELS) as FinanceCategoryGroup[]).map(
                  (group) => (
                    <SelectItem key={group} value={group}>
                      {FINANCE_GROUP_LABELS[group]}
                    </SelectItem>
                  )
                )}
              </SelectContent>
            </Select>
            <FieldDescription>
              «Ingresos» se usa solo para ingresos; el resto, para gastos.
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="category-behavior">Comportamiento</FieldLabel>
            <Select
              name="costBehavior"
              items={[
                { value: "VARIABLE", label: "Variable" },
                { value: "FIXED", label: "Fijo" },
                { value: "MIXED", label: "Mixto" },
              ]}
              defaultValue="VARIABLE"
            >
              <SelectTrigger id="category-behavior">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="VARIABLE">Variable</SelectItem>
                <SelectItem value="FIXED">Fijo</SelectItem>
                <SelectItem value="MIXED">Mixto</SelectItem>
              </SelectContent>
            </Select>
            <FieldDescription>
              Variable sube con las ventas; fijo se mantiene cada periodo.
            </FieldDescription>
          </Field>
          <Field orientation="horizontal">
            <Checkbox id="category-deductible" name="isDeductible" defaultChecked />
            <FieldLabel htmlFor="category-deductible" className="font-normal">
              Deducible para IVA
            </FieldLabel>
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
              Crear categoría
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
