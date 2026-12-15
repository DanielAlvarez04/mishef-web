"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { ListChecksIcon, Loader2Icon } from "lucide-react"

import { setOrganizationServiceTypes } from "@/app/(app)/settings/actions"
import { AutoSaveIndicator } from "@/components/settings/auto-save-indicator"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { FieldError } from "@/components/ui/field"
import { useAutoSave } from "@/hooks/use-auto-save"
import { sameStringSet } from "@/lib/diff"
import { SERVICE_TYPES } from "@/lib/service-types"

/**
 * Tipos de servicio que ofrece el negocio.
 *
 * Los cuatro primeros (Mesa, Mostrador, Drive-Thru y Para llevar) controlan
 * los chips que aparecen en la comanda del POS; las opciones de entrega y
 * venta en línea se guardan solo como información del negocio.
 */
export function ServiceTypesCard({
  serviceTypes,
  canManage,
}: {
  serviceTypes: string[]
  canManage: boolean
}) {
  const router = useRouter()
  const auto = useAutoSave()
  const [selected, setSelected] = React.useState<string[]>(() => [
    ...serviceTypes,
  ])

  const pending = auto.status === "saving"

  function toggle(value: string, checked: boolean) {
    const current = selected
    const next = checked
      ? [...new Set([...current, value])]
      : current.filter((item) => item !== value)

    if (sameStringSet(current, next)) return

    setSelected(next)
    void auto
      .run(() => setOrganizationServiceTypes(next))
      .then((ok) => {
        if (ok) router.refresh()
      })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ListChecksIcon className="size-4" />
          Tipo de servicio que ofreces
        </CardTitle>
        <CardDescription>
          Elige cómo atiendes a tus clientes. En la comanda del POS solo se
          muestran los chips de Mesa, Mostrador, Drive-Thru y Para llevar.
        </CardDescription>
        <CardAction>
          <AutoSaveIndicator status={auto.status} />
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          {SERVICE_TYPES.map((type) => {
            const id = `service-type-${type.value.replace(/[^a-z0-9]+/g, "-")}`

            return (
              <label
                key={type.value}
                htmlFor={id}
                className="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors hover:bg-accent/50 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60"
              >
                <Checkbox
                  id={id}
                  checked={selected.includes(type.value)}
                  onCheckedChange={(checked) =>
                    toggle(type.value, checked === true)
                  }
                  disabled={!canManage || pending}
                />
                <span>{type.label}</span>
                {type.posChip ? null : (
                  <span className="ml-auto text-xs text-muted-foreground">
                    No aparece en la comanda
                  </span>
                )}
              </label>
            )
          })}
        </div>

        {pending ? (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2Icon className="size-3 animate-spin" />
            Guardando…
          </p>
        ) : null}

        {!canManage ? (
          <p className="text-xs text-muted-foreground">
            Solo administración puede cambiar los tipos de servicio.
          </p>
        ) : null}

        {auto.error ? <FieldError>{auto.error}</FieldError> : null}
      </CardContent>
    </Card>
  )
}
