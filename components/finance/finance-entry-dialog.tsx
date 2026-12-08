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
import { DatePicker } from "@/components/ui/date-picker"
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
import { Textarea } from "@/components/ui/textarea"
import { todayISO } from "@/lib/date"
import type {
  FinanceAccount,
  FinanceCategory,
  FinanceEntry,
  FinanceEntryKind,
} from "@/lib/finance"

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
  const selectableCategories = categories.filter(
    (category) =>
      category.isActive &&
      ((isExpense
        ? category.group !== "REVENUE"
        : category.group === "REVENUE") ||
        category.id === entry?.category?.id)
  )
  const categoryItems = [
    { value: "none", label: "Sin categoría" },
    ...selectableCategories.map((category) => ({
      value: category.id,
      label: category.name,
    })),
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
                <Field>
                  <FieldLabel htmlFor="finance-date">Fecha</FieldLabel>
                  <DatePicker
                    id="finance-date"
                    name="issueDate"
                    defaultValue={entry?.issueDate ?? todayISO()}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="finance-total" required>
                    Total
                  </FieldLabel>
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
                  <FieldDescription>
                    El total ya incluye IVA e IEPS.
                  </FieldDescription>
                </Field>
              </div>

              <Field>
                <FieldLabel htmlFor="finance-description" required>
                  Descripción
                </FieldLabel>
                <Input
                  id="finance-description"
                  name="description"
                  placeholder={
                    isExpense ? "Ej. Renta de marzo" : "Ej. Renta de salón"
                  }
                  defaultValue={entry?.description ?? undefined}
                  maxLength={300}
                  required
                />
              </Field>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="finance-category">Categoría</FieldLabel>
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
                      {selectableCategories.map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          {category.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="finance-account">Cuenta</FieldLabel>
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
                </Field>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor="finance-tax">IVA incluido</FieldLabel>
                  <Input
                    id="finance-tax"
                    name="tax"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    defaultValue={entry?.tax ?? undefined}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="finance-ieps">IEPS incluido</FieldLabel>
                  <Input
                    id="finance-ieps"
                    name="ieps"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    defaultValue={entry?.ieps ?? undefined}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="finance-reference">Referencia</FieldLabel>
                  <Input
                    id="finance-reference"
                    name="reference"
                    placeholder="Folio, factura o nota"
                    defaultValue={entry?.reference ?? undefined}
                    maxLength={120}
                  />
                </Field>
              </div>

              {!isExpense ? (
                <Field>
                  <FieldLabel htmlFor="finance-customer">Cliente</FieldLabel>
                  <Input
                    id="finance-customer"
                    name="customerName"
                    placeholder="Opcional"
                    defaultValue={entry?.customerName ?? undefined}
                    maxLength={160}
                  />
                </Field>
              ) : null}

              <Field>
                <FieldLabel htmlFor="finance-notes">Notas</FieldLabel>
                <Textarea
                  id="finance-notes"
                  name="notes"
                  rows={2}
                  placeholder="Opcional"
                  defaultValue={entry?.notes ?? undefined}
                />
              </Field>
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
