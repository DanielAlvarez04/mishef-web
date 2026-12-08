"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"

import {
  createFinanceEntry,
  updateFinanceEntryPartial,
} from "@/app/(app)/finance/actions"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import type {
  FinanceAccount,
  FinanceCategory,
  FinanceEntry,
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
  entry = null,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  kind: FinanceEntryKind
  categories: FinanceCategory[]
  accounts: FinanceAccount[]
  entry?: FinanceEntry | null
}) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const entryKind = entry?.kind ?? kind
  const isExpense = entryKind === "EXPENSE"
  const editing = Boolean(entry)
  const categoryItems = [
    { value: "none", label: "Sin categoría" },
    ...categories
      .filter((category) => category.isActive)
      .map((category) => ({ value: category.id, label: category.name })),
  ]
  const accountItems = [
    { value: "none", label: "Sin cuenta" },
    ...accounts
      .filter((account) => account.isActive)
      .map((account) => ({ value: account.id, label: account.name })),
  ]

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)

    if (entry) {
      const changes: Record<string, unknown> = {}
      const date = String(form.get("issueDate") ?? "")
      const description = String(form.get("description") ?? "").trim()
      const total = Number(form.get("total") ?? 0)
      const tax = Number(form.get("tax") ?? 0)
      const ieps = Number(form.get("ieps") ?? 0)
      const categoryId = String(form.get("categoryId") ?? "")
      const accountId = String(form.get("accountId") ?? "")
      const normalizedCategoryId = categoryId === "none" ? "" : categoryId
      const normalizedAccountId = accountId === "none" ? "" : accountId
      const customerName = String(form.get("customerName") ?? "").trim()
      const reference = String(form.get("reference") ?? "").trim()
      const notes = String(form.get("notes") ?? "").trim()

      if (date !== entry.issueDate.slice(0, 10)) changes.issueDate = date
      if (description !== entry.description) changes.description = description
      if (total !== Number(entry.total)) changes.total = total
      if (tax !== Number(entry.tax)) changes.tax = tax
      if (ieps !== Number(entry.ieps)) changes.ieps = ieps
      if (normalizedCategoryId !== (entry.category?.id ?? "")) {
        changes.categoryId = normalizedCategoryId || null
      }
      if (normalizedAccountId !== (entry.account?.id ?? "")) {
        changes.accountId = normalizedAccountId || null
      }
      if (customerName !== (entry.customerName ?? "")) {
        changes.customerName = customerName || null
      }
      if (reference !== (entry.reference ?? "")) {
        changes.reference = reference || null
      }
      if (notes !== (entry.notes ?? "")) changes.notes = notes || null

      if (Object.keys(changes).length === 0) {
        toast.info("Sin cambios")
        return
      }

      startTransition(async () => {
        const result = await updateFinanceEntryPartial(entry.id, changes)

        if (!result.ok) {
          toast.error(result.message ?? "No se pudo actualizar el movimiento")
          return
        }

        toast.success("Movimiento actualizado")
        onOpenChange(false)
        router.refresh()
      })
      return
    }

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
      <DialogContent
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0! sm:max-w-lg"
        mobile="full"
      >
        <form
          key={entry?.id ?? "new"}
          onSubmit={submit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="scroll-fade-y no-scrollbar min-h-0 flex-1 overflow-y-auto p-6">
            <div className="grid gap-6">
        <DialogHeader>
          <DialogTitle>
            {editing
              ? isExpense
                ? "Editar gasto"
                : "Editar ingreso"
              : isExpense
                ? "Nuevo gasto"
                : "Nuevo ingreso"}
          </DialogTitle>
          <DialogDescription>
            {editing
              ? "Solo se guardan los campos que cambies."
              : isExpense
                ? "Registra una salida de dinero. La utilidad y el flujo de caja se actualizan al guardar."
                : "Registra un ingreso distinto a las ventas del POS."}
          </DialogDescription>
        </DialogHeader>

          <input type="hidden" name="kind" value={entryKind} />

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="finance-date">Fecha</Label>
              <Input
                id="finance-date"
                name="issueDate"
                type="date"
                defaultValue={entry?.issueDate.slice(0, 10) ?? today()}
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
                defaultValue={entry?.total ?? undefined}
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
              defaultValue={entry?.description ?? undefined}
              maxLength={300}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="finance-category">Categoría</Label>
              <Select
                name="categoryId"
                items={categoryItems}
                defaultValue={entry?.category?.id ?? "none"}
              >
                <SelectTrigger id="finance-category">
                  <SelectValue placeholder="Sin categoría" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin categoría</SelectItem>
                  {categories
                    .filter((category) => category.isActive)
                    .map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="finance-account">Cuenta</Label>
              <Select
                name="accountId"
                items={accountItems}
                defaultValue={
                  entry?.account?.id ?? accounts[0]?.id ?? "none"
                }
              >
                <SelectTrigger id="finance-account">
                  <SelectValue placeholder="Sin cuenta" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin cuenta</SelectItem>
                  {accounts
                    .filter((account) => account.isActive)
                    .map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        {account.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="finance-tax">IVA incluido</Label>
              <Input
                id="finance-tax"
                name="tax"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                defaultValue={entry?.tax ?? undefined}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="finance-ieps">IEPS incluido</Label>
              <Input
                id="finance-ieps"
                name="ieps"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                defaultValue={entry?.ieps ?? undefined}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="finance-reference">Referencia</Label>
              <Input
                id="finance-reference"
                name="reference"
                placeholder="Folio, factura o nota"
                defaultValue={entry?.reference ?? undefined}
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
                defaultValue={entry?.customerName ?? undefined}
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
              defaultValue={entry?.notes ?? undefined}
            />
          </div>

            </div>
          </div>

          <DialogFooter className="mx-0 mb-0 shrink-0 rounded-none">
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
              {editing
                ? "Guardar cambios"
                : isExpense
                  ? "Guardar gasto"
                  : "Guardar ingreso"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
