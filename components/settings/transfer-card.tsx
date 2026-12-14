"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { LandmarkIcon } from "lucide-react"

import { updateOrganizationTransfer } from "@/app/(app)/settings/actions"
import { AutoSaveIndicator } from "@/components/settings/auto-save-indicator"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { useAutoSave } from "@/hooks/use-auto-save"
import { sameText } from "@/lib/diff"

export function TransferCard({
  transferEnabled,
  transferClabe,
  transferBank,
  transferAccountHolder,
  transferInstructions,
  canManage,
}: {
  transferEnabled: boolean
  transferClabe: string | null
  transferBank: string | null
  transferAccountHolder: string | null
  transferInstructions: string | null
  canManage: boolean
}) {
  const router = useRouter()
  const auto = useAutoSave()
  const [enabled, setEnabled] = React.useState(transferEnabled)
  const [clabe, setClabe] = React.useState(transferClabe ?? "")
  const [bank, setBank] = React.useState(transferBank ?? "")
  const [holder, setHolder] = React.useState(transferAccountHolder ?? "")
  const [instructions, setInstructions] = React.useState(
    transferInstructions ?? ""
  )
  const [error, setError] = React.useState<string | null>(null)

  function save(input: {
    transferEnabled?: boolean
    transferClabe?: string | null
    transferBank?: string | null
    transferAccountHolder?: string | null
    transferInstructions?: string | null
  }) {
    void auto.run(() => updateOrganizationTransfer(input)).then((ok) => {
      if (ok) {
        setError(null)
        router.refresh()
      }
    })
  }

  function changeEnabled(next: boolean) {
    if (next && (!/^\d{18}$/.test(clabe) || !holder.trim())) {
      setError("Completa la CLABE y el titular antes de activar.")
      return
    }

    setEnabled(next)
    save({
      transferEnabled: next,
      transferClabe: clabe.trim() || null,
      transferAccountHolder: holder.trim() || null,
    })
  }

  function saveClabe() {
    const value = clabe.trim()

    if (value && !/^\d{18}$/.test(value)) {
      setError("La CLABE debe tener exactamente 18 dígitos.")
      return
    }

    setError(null)
    setClabe(value)
    if (!sameText(transferClabe, value || null)) {
      save({ transferClabe: value || null })
    }
  }

  function saveBank() {
    const value = bank.trim()
    setBank(value)
    if (!sameText(transferBank, value || null)) {
      save({ transferBank: value || null })
    }
  }

  function saveHolder() {
    const value = holder.trim()
    setHolder(value)
    if (!sameText(transferAccountHolder, value || null)) {
      save({ transferAccountHolder: value || null })
    }
  }

  function saveInstructions() {
    const value = instructions.trim()
    setInstructions(value)
    if (!sameText(transferInstructions, value || null)) {
      save({ transferInstructions: value || null })
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <LandmarkIcon className="size-4" />
          Transferencias bancarias
        </CardTitle>
        <CardDescription>
          Recibe pagos por transferencia desde el menú público. El pedido queda
          pendiente hasta que confirmes el dinero en el POS.
        </CardDescription>
        <CardAction>
          <AutoSaveIndicator status={auto.status} />
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4 text-sm">
        <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <div className="flex flex-col gap-0.5">
            <span className="font-medium">Aceptar transferencias</span>
            <span className="text-xs text-muted-foreground">
              Se muestra como opción de pago en pickup y domicilio.
            </span>
          </div>
          <Switch
            checked={enabled}
            onCheckedChange={changeEnabled}
            disabled={!canManage}
            aria-label="Aceptar transferencias bancarias"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="transfer-clabe">CLABE interbancaria</FieldLabel>
            <Input
              id="transfer-clabe"
              value={clabe}
              inputMode="numeric"
              maxLength={18}
              placeholder="18 dígitos"
              disabled={!canManage}
              onChange={(event) =>
                setClabe(event.target.value.replace(/\D/g, "").slice(0, 18))
              }
              onBlur={saveClabe}
            />
            <FieldDescription>
              Es la cuenta donde recibirás las transferencias.
            </FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="transfer-bank">Banco</FieldLabel>
            <Input
              id="transfer-bank"
              value={bank}
              maxLength={80}
              placeholder="Ej. BBVA"
              disabled={!canManage}
              onChange={(event) => setBank(event.target.value)}
              onBlur={saveBank}
            />
          </Field>
        </div>

        <Field>
          <FieldLabel htmlFor="transfer-holder">Titular de la cuenta</FieldLabel>
          <Input
            id="transfer-holder"
            value={holder}
            maxLength={120}
            placeholder="Nombre como aparece en el banco"
            disabled={!canManage}
            onChange={(event) => setHolder(event.target.value)}
            onBlur={saveHolder}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="transfer-instructions">
            Instrucciones adicionales
          </FieldLabel>
          <Textarea
            id="transfer-instructions"
            value={instructions}
            maxLength={500}
            rows={2}
            placeholder="Ej. Envía el comprobante por WhatsApp al confirmar tu pedido."
            disabled={!canManage}
            onChange={(event) => setInstructions(event.target.value)}
            onBlur={saveInstructions}
          />
          <FieldDescription>
            Se muestran al comensal junto con la CLABE y la referencia.
          </FieldDescription>
        </Field>

        {error || auto.error ? (
          <FieldError>{error ?? auto.error}</FieldError>
        ) : null}
      </CardContent>
    </Card>
  )
}
