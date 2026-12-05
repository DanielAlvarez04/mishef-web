"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

import { updateOrganizationTaxSettings } from "@/app/(app)/settings/actions"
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
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { useAutoSave } from "@/hooks/use-auto-save"
import { sameNumber } from "@/lib/diff"

/** Convierte `0.16` en `16` sin arrastrar decimales binarios. */
function toPercent(taxRate: string): string {
  const value = Number(taxRate)
  if (!Number.isFinite(value)) return "16"
  return String(Math.round(value * 10000) / 100)
}

/**
 * Impuesto del negocio.
 *
 * Es la tasa que se aplica a los artículos que no tienen una propia. En
 * México el precio del catálogo ya la incluye; en EE. UU. lo normal es que se
 * sume al cobrar.
 */
export function TaxSettingsCard({
  taxRate,
  pricesIncludeTax,
  canManage,
}: {
  taxRate: string
  pricesIncludeTax: boolean
  canManage: boolean
}) {
  const router = useRouter()
  const auto = useAutoSave()
  const [value, setValue] = useState(() => toPercent(taxRate))
  const [includeTax, setIncludeTax] = useState(pricesIncludeTax)

  const percent = Number(value.replace(",", "."))
  const preview = Number.isFinite(percent) ? percent : 0
  const label = includeTax ? "IVA" : "Sales Tax"

  function saveRate() {
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      return
    }

    if (sameNumber(toPercent(taxRate), percent)) return

    void auto
      .run(() => updateOrganizationTaxSettings({ taxRate: percent / 100 }))
      .then((ok) => {
        if (ok) router.refresh()
      })
  }

  function saveMode(next: boolean) {
    if (next === pricesIncludeTax) return

    setIncludeTax(next)
    void auto
      .run(() => updateOrganizationTaxSettings({ pricesIncludeTax: next }))
      .then((ok) => {
        if (ok) {
          router.refresh()
        } else {
          setIncludeTax(pricesIncludeTax)
        }
      })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Impuesto</CardTitle>
        <CardDescription>
          Se aplica a los artículos que no tengan una tasa propia y a los
          pedidos nuevos. Los pedidos ya registrados conservan su impuesto.
        </CardDescription>
        <CardAction>
          <AutoSaveIndicator status={auto.status} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor="organization-prices-include-tax">
              Los precios incluyen impuesto
            </Label>
            <p className="text-xs text-muted-foreground">
              {includeTax
                ? "El precio del catálogo es el final; el impuesto se desglosa en el ticket."
                : "El precio del catálogo es neto; el impuesto se suma al cobrar."}
            </p>
          </div>
          <Switch
            id="organization-prices-include-tax"
            checked={includeTax}
            disabled={!canManage}
            onCheckedChange={saveMode}
          />
        </div>

        <Field className="max-w-40">
          <FieldLabel htmlFor="organization-tax">
            Tasa de {label} (%)
          </FieldLabel>
          <Input
            id="organization-tax"
            name="taxRate"
            type="number"
            min="0"
            max="100"
            step="0.01"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onBlur={saveRate}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur()
            }}
            disabled={!canManage}
          />
          <FieldDescription>
            {preview} % ·{" "}
            {includeTax
              ? "los precios del catálogo ya incluyen impuesto."
              : "el impuesto se suma al total del ticket."}
          </FieldDescription>
        </Field>

        <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
          Cambiar el modo no convierte los precios existentes: solo cambia cómo
          se interpretan. Revisa el catálogo después de cambiarlo.
        </p>

        {!canManage ? (
          <p className="text-xs text-muted-foreground">
            Solo administración puede cambiar el impuesto del negocio.
          </p>
        ) : null}

        {auto.error ? <FieldError>{auto.error}</FieldError> : null}
        {Number.isFinite(percent) && (percent < 0 || percent > 100) ? (
          <FieldError>Escribe una tasa entre 0 y 100.</FieldError>
        ) : null}
      </CardContent>
    </Card>
  )
}
