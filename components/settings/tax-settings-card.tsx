"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

import { updateOrganizationTaxRate } from "@/app/(app)/settings/actions"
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
import { useAutoSave } from "@/hooks/use-auto-save"
import { sameNumber } from "@/lib/diff"

/** Convierte `0.16` en `16` sin arrastrar decimales binarios. */
function toPercent(taxRate: string): string {
  const value = Number(taxRate)
  if (!Number.isFinite(value)) return "16"
  return String(Math.round(value * 10000) / 100)
}

/**
 * IVA del negocio.
 *
 * Es la tasa que se aplica a los artículos que no tienen una propia y la que
 * usan los pedidos nuevos para separar el impuesto del precio final.
 */
export function TaxSettingsCard({
  taxRate,
  canManage,
}: {
  taxRate: string
  canManage: boolean
}) {
  const router = useRouter()
  const auto = useAutoSave()
  const [value, setValue] = useState(() => toPercent(taxRate))

  const percent = Number(value.replace(",", "."))
  const preview = Number.isFinite(percent) ? percent : 0

  function save() {
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      return
    }

    if (sameNumber(toPercent(taxRate), percent)) return

    void auto.run(() => updateOrganizationTaxRate(percent / 100)).then((ok) => {
      if (ok) router.refresh()
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>IVA</CardTitle>
        <CardDescription>
          Se aplica a los artículos que no tengan una tasa propia y a los
          pedidos nuevos. Los pedidos ya registrados conservan su IVA.
        </CardDescription>
        <CardAction>
          <AutoSaveIndicator status={auto.status} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Field className="max-w-40">
          <FieldLabel htmlFor="organization-tax">Tasa de IVA (%)</FieldLabel>
          <Input
            id="organization-tax"
            name="taxRate"
            type="number"
            min="0"
            max="100"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onBlur={save}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur()
            }}
            disabled={!canManage}
          />
          <FieldDescription>
            {preview} % · el precio del catálogo ya incluye IVA.
          </FieldDescription>
        </Field>

        {!canManage ? (
          <p className="text-xs text-muted-foreground">
            Solo administración puede cambiar el IVA del negocio.
          </p>
        ) : null}

        {auto.error ? <FieldError>{auto.error}</FieldError> : null}
        {Number.isFinite(percent) && (percent < 0 || percent > 100) ? (
          <FieldError>Escribe un IVA entre 0 y 100.</FieldError>
        ) : null}
      </CardContent>
    </Card>
  )
}
