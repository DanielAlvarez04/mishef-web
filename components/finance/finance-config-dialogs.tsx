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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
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
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="account-name">Nombre</Label>
            <Input id="account-name" name="name" placeholder="Ej. Banco principal" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="account-type">Tipo</Label>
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
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="account-opening">Saldo inicial</Label>
            <Input
              id="account-opening"
              name="openingBalance"
              type="number"
              step="0.01"
              placeholder="0.00"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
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
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="category-name">Nombre</Label>
            <Input id="category-name" name="name" placeholder="Ej. Publicidad" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="category-group">Grupo</Label>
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
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="category-behavior">Comportamiento</Label>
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
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox name="isDeductible" defaultChecked />
            Deducible para IVA
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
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
