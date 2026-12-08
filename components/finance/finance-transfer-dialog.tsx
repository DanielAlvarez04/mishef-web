"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"

import { createFinanceTransfer } from "@/app/(app)/finance/actions"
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
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { todayISO } from "@/lib/date"
import type { FinanceAccount } from "@/lib/finance"

export function FinanceTransferDialog({
  open,
  onOpenChange,
  accounts,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  accounts: FinanceAccount[]
}) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const accountItems = accounts.map((account) => ({
    value: account.id,
    label: account.name,
  }))

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)

    startTransition(async () => {
      const result = await createFinanceTransfer(form)

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo registrar la transferencia")
        return
      }

      toast.success("Transferencia registrada")
      onOpenChange(false)
      router.refresh()
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" mobile="full">
        <DialogHeader>
          <DialogTitle>Transferir entre cuentas</DialogTitle>
          <DialogDescription>
            Mueve efectivo de caja a banco o entre cuentas. No afecta la
            utilidad.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="transfer-from" required>
                Desde
              </FieldLabel>
              <Select
                name="fromAccountId"
                items={accountItems}
                required
                defaultValue={accounts[0]?.id ?? undefined}
              >
                <SelectTrigger id="transfer-from">
                  <SelectValue placeholder="Selecciona una cuenta" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="transfer-to" required>
                Hacia
              </FieldLabel>
              <Select
                name="toAccountId"
                items={accountItems}
                required
                defaultValue={accounts[1]?.id ?? accounts[0]?.id ?? undefined}
              >
                <SelectTrigger id="transfer-to">
                  <SelectValue placeholder="Selecciona una cuenta" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((account) => (
                    <SelectItem key={account.id} value={account.id}>
                      {account.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="transfer-amount" required>
                Monto
              </FieldLabel>
              <Input
                id="transfer-amount"
                name="amount"
                type="number"
                min="0.01"
                step="0.01"
                required
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="transfer-fee">Comisión</FieldLabel>
              <Input
                id="transfer-fee"
                name="fee"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
              />
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor="transfer-date">Fecha</FieldLabel>
            <DatePicker
              id="transfer-date"
              name="occurredAt"
              defaultValue={todayISO()}
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="transfer-reference">Referencia</FieldLabel>
            <Input
              id="transfer-reference"
              name="reference"
              placeholder="Opcional"
              maxLength={160}
            />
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
              Transferir
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
