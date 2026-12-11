"use client"

import * as React from "react"
import { SaveIcon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { updateLoyaltyProgram } from "@/lib/loyalty-actions"
import type { LoyaltyProgram } from "@/lib/loyalty"

export function LoyaltyProgramForm({
  initial,
  canManage,
}: {
  initial: LoyaltyProgram
  canManage: boolean
}) {
  const [program, setProgram] = React.useState(initial)
  const [pending, startTransition] = React.useTransition()

  const update = <K extends keyof LoyaltyProgram>(
    key: K,
    value: LoyaltyProgram[K]
  ) => setProgram((current) => ({ ...current, [key]: value }))

  const save = () => {
    const patch: Partial<LoyaltyProgram> = {}
    if (program.enabled !== initial.enabled) patch.enabled = program.enabled
    if (program.earnPercent !== initial.earnPercent) {
      patch.earnPercent = program.earnPercent
    }
    if (program.minPurchase !== initial.minPurchase) {
      patch.minPurchase = program.minPurchase
    }
    if (program.maxRedemptionPercent !== initial.maxRedemptionPercent) {
      patch.maxRedemptionPercent = program.maxRedemptionPercent
    }
    if (program.expirationDays !== initial.expirationDays) {
      patch.expirationDays = program.expirationDays
    }
    if (program.earnBase !== initial.earnBase) patch.earnBase = program.earnBase
    if ((program.terms ?? null) !== (initial.terms ?? null)) {
      patch.terms = program.terms
    }

    if (Object.keys(patch).length === 0) {
      toast.info("Sin cambios")
      return
    }

    startTransition(async () => {
      const result = await updateLoyaltyProgram(patch)
      if (!result.ok) {
        toast.error(result.message ?? "No se pudo guardar")
        return
      }
      toast.success("Programa actualizado")
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Programa de cashback</CardTitle>
        <CardDescription>
          Define cuánto devuelve el negocio, sobre qué compra y cuándo vence.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <Label>Programa activo</Label>
            <span className="text-sm text-muted-foreground">
              Si se apaga, no se acumula ni se puede canjear.
            </span>
          </div>
          <Switch
            checked={program.enabled}
            onCheckedChange={(enabled) => update("enabled", enabled)}
            disabled={!canManage}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="earn-percent">Porcentaje de cashback</Label>
            <Input
              id="earn-percent"
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={program.earnPercent}
              onChange={(event) =>
                update("earnPercent", Number(event.target.value))
              }
              disabled={!canManage}
            />
            <span className="text-xs text-muted-foreground">
              Sugerido: 5 %. Ejemplo: $200 × 5 % = $10.
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="min-purchase">Compra mínima</Label>
            <Input
              id="min-purchase"
              type="number"
              min={0}
              step="0.01"
              value={program.minPurchase}
              onChange={(event) =>
                update("minPurchase", Number(event.target.value))
              }
              disabled={!canManage}
            />
            <span className="text-xs text-muted-foreground">
              0 = cualquier compra.
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="max-redeem">Tope de canje (%)</Label>
            <Input
              id="max-redeem"
              type="number"
              min={1}
              max={100}
              value={program.maxRedemptionPercent}
              onChange={(event) =>
                update("maxRedemptionPercent", Number(event.target.value))
              }
              disabled={!canManage}
            />
            <span className="text-xs text-muted-foreground">
              100 = el cashback puede cubrir toda la cuenta.
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="expiration-days">Vigencia (días)</Label>
            <Input
              id="expiration-days"
              type="number"
              min={1}
              max={3650}
              value={program.expirationDays ?? ""}
              onChange={(event) =>
                update(
                  "expirationDays",
                  event.target.value ? Number(event.target.value) : null
                )
              }
              disabled={!canManage}
              placeholder="Sin vencimiento"
            />
            <span className="text-xs text-muted-foreground">
              Vacío = no vence.
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label>Base para calcular</Label>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={program.earnBase === "TOTAL" ? "default" : "outline"}
              onClick={() => update("earnBase", "TOTAL")}
              disabled={!canManage}
            >
              Total pagado
            </Button>
            <Button
              type="button"
              size="sm"
              variant={program.earnBase === "SUBTOTAL" ? "default" : "outline"}
              onClick={() => update("earnBase", "SUBTOTAL")}
              disabled={!canManage}
            >
              Sin impuesto
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="loyalty-terms">Términos para el cliente</Label>
          <Textarea
            id="loyalty-terms"
            value={program.terms ?? ""}
            onChange={(event) => update("terms", event.target.value || null)}
            maxLength={500}
            rows={3}
            disabled={!canManage}
            placeholder="El cashback se puede canjear en este negocio..."
          />
        </div>

        {canManage ? (
          <div className="flex justify-end">
            <Button onClick={save} disabled={pending}>
              <SaveIcon />
              Guardar programa
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
