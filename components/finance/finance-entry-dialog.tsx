"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"

import { createFinanceEntry } from "@/app/(app)/finance/actions"
import { Button } from "@/components/ui/button"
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
import { Textarea } from "@/components/ui/textarea"
import type {
  FinanceAccount,
  FinanceCategory,
  FinanceEntryKind,
} from "@/lib/finance"

function today(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${now.getFullYear()}-${month}-${day}`
}

export function FinanceEntryDialog({
  open,
  onOpenChange,
  kind,
  categories,
  accounts,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  kind: FinanceEntryKind
  categories: FinanceCategory[]
  accounts: FinanceAccount[]
}) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const isExpense = kind === "EXPENSE"

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)

    startTransition(async () => {
      const result = await createFinanceEntry(form)

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo guardar el movimiento")
        return
      }

      toast.success(isExpense ? "Gasto registrado" : "Ingreso registrado")
      onOpenChange(false)
      router.refresh()
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" mobile="full">
        <DialogHeader>
          <DialogTitle>{isExpense ? "Nuevo gasto" : "Nuevo ingreso"}</DialogTitle>
          <DialogDescription>
            {isExpense
              ? "Registra una salida de dinero. La utilidad y el flujo de caja se actualizan al guardar."
              : "Registra un ingreso distinto a las ventas del POS."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <input type="hidden" name="kind" value={kind} />

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="finance-date">Fecha</Label>
              <Input
                id="finance-date"
                name="issueDate"
                type="date"
                defaultValue={today()}
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="finance-total">Total</Label>
              <Input
                id="finance-total"
                name="total"
                type="number"
                min="0.01"
                step="0.01"
                placeholder="0.00"
                required
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="finance-description">Descripción</Label>
            <Input
              id="finance-description"
              name="description"
              placeholder={isExpense ? "Ej. Renta de marzo" : "Ej. Renta de salón"}
              maxLength={300}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="finance-category">Categoría</Label>
              <select
                id="finance-category"
                name="categoryId"
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                defaultValue=""
              >
                <option value="">Sin categoría</option>
                {categories
                  .filter((category) => category.isActive)
                  .map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="finance-account">Cuenta</Label>
              <select
                id="finance-account"
                name="accountId"
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                defaultValue={accounts[0]?.id ?? ""}
              >
                <option value="">Sin cuenta</option>
                {accounts
                  .filter((account) => account.isActive)
                  .map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="finance-tax">IVA incluido</Label>
              <Input
                id="finance-tax"
                name="tax"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="finance-reference">Referencia</Label>
              <Input
                id="finance-reference"
                name="reference"
                placeholder="Folio, factura o nota"
                maxLength={120}
              />
            </div>
          </div>

          {!isExpense ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="finance-customer">Cliente</Label>
              <Input
                id="finance-customer"
                name="customerName"
                placeholder="Opcional"
                maxLength={160}
              />
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="finance-notes">Notas</Label>
            <Textarea
              id="finance-notes"
              name="notes"
              rows={2}
              placeholder="Opcional"
            />
          </div>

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
              {isExpense ? "Guardar gasto" : "Guardar ingreso"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
