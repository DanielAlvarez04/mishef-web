"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  ChartNoAxesColumnIcon,
  ClockIcon,
  HistoryIcon,
} from "lucide-react"
import { toast } from "sonner"

import { updateKitchenSettings } from "@/app/(app)/settings/actions"
import { AutoSaveIndicator } from "@/components/settings/auto-save-indicator"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  FieldError,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { useAutoSave } from "@/hooks/use-auto-save"
import { sameNumber } from "@/lib/diff"
import type { KitchenSettings } from "@/lib/kitchen"

/**
 * Tiempo de preparación del negocio.
 *
 * El manual es el respaldo de los artículos sin tiempo propio. El histórico
 * usa la mediana real de `inicio → lista` y solo se habilita cuando hay
 * suficientes muestras o días de operación.
 */
export function KitchenPrepCard({
  settings,
  canManage,
}: {
  settings: KitchenSettings
  canManage: boolean
}) {
  const router = useRouter()
  const auto = useAutoSave()
  const pending = auto.status === "saving"
  const [value, setValue] = useState(String(settings.prepMinutes))
  const [queueValue, setQueueValue] = useState(String(settings.queueMinutes))

  const minutes = Number(value)
  const queueMinutes = Number(queueValue)
  const valid =
    Number.isInteger(minutes) && minutes >= 5 && minutes <= 180
  const queueValid =
    Number.isInteger(queueMinutes) && queueMinutes >= 1 && queueMinutes <= 60
  const historical = settings.historical
  const canUseHistorical =
    historical.available && historical.averageMinutes !== null

  const saveTimes = () => {
    if (!valid) {
      toast.error("El tiempo debe ser un entero entre 5 y 180 minutos")
      return
    }

    if (!queueValid) {
      toast.error("La espera en cola debe ser un entero entre 1 y 60 minutos")
      return
    }

    const changes: { prepMinutes?: number; queueMinutes?: number } = {}

    if (!sameNumber(minutes, settings.prepMinutes)) {
      changes.prepMinutes = minutes
    }

    if (!sameNumber(queueMinutes, settings.queueMinutes)) {
      changes.queueMinutes = queueMinutes
    }

    if (!changes.prepMinutes && !changes.queueMinutes) {
      toast.info("Sin cambios")
      return
    }

    void auto.run(() => updateKitchenSettings(changes)).then((ok) => {
      if (ok) router.refresh()
    })
  }

  const setSource = (useHistorical: boolean) => {
    const source = useHistorical ? "HISTORICAL" : "MANUAL"

    if (source === settings.source) return

    void auto.run(() => updateKitchenSettings({ source })).then((ok) => {
      if (ok) router.refresh()
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ClockIcon className="size-4" />
          Tiempos de cocina
        </CardTitle>
        <CardDescription>
          El tiempo de preparación respalda a los artículos sin tiempo propio y
          define el rango del cronómetro. La espera en cola controla la cuenta
          regresiva ámbar de Pendiente.
        </CardDescription>
        <CardAction>
          <div className="flex items-center gap-2">
            <AutoSaveIndicator status={auto.status} />
            <Badge variant={settings.usingHistorical ? "secondary" : "outline"}>
              {settings.usingHistorical
                ? `Histórico · ${settings.effectiveMinutes} min`
                : `Manual · ${settings.effectiveMinutes} min`}
            </Badge>
          </div>
        </CardAction>
      </CardHeader>

      <CardContent className="gap-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2 border-b pb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <div className="min-w-0">
              <FieldLabel htmlFor="kitchen-prep-minutes">
                Tiempo manual (min)
              </FieldLabel>
              <p className="text-xs text-muted-foreground">
                Respaldo para artículos sin tiempo propio.
              </p>
            </div>
            <Input
              id="kitchen-prep-minutes"
              type="number"
              min="5"
              max="180"
              step="1"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              onBlur={saveTimes}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur()
              }}
              disabled={!canManage || pending}
              required
              className="w-full sm:w-28"
            />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <div className="min-w-0">
              <FieldLabel htmlFor="kitchen-queue-minutes">
                Espera en cola (min)
              </FieldLabel>
              <p className="text-xs text-muted-foreground">
                Cuenta regresiva antes de empezar la ronda.
              </p>
            </div>
            <Input
              id="kitchen-queue-minutes"
              type="number"
              min="1"
              max="60"
              step="1"
              value={queueValue}
              onChange={(event) => setQueueValue(event.target.value)}
              onBlur={saveTimes}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur()
              }}
              disabled={!canManage || pending}
              required
              className="w-full sm:w-28"
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-lg border border-border/60 p-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <HistoryIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div className="flex flex-col gap-1 text-sm">
                <span className="font-medium">Usar el promedio real</span>
                <span className="text-muted-foreground">
                  {canUseHistorical
                    ? `Mediana real de ${historical.averageMinutes} min en los últimos ${historical.windowDays} días.`
                    : "Todavía no hay datos suficientes para usar el promedio real."}
                </span>
              </div>
            </div>
            <Switch
              checked={settings.source === "HISTORICAL"}
              onCheckedChange={setSource}
              disabled={!canManage || pending || !canUseHistorical}
              aria-label="Usar el promedio histórico de preparación"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="outline" className="gap-1 tabular-nums">
              <ChartNoAxesColumnIcon className="size-3" />
              {historical.samples} / {historical.minRounds} muestras
            </Badge>
            <Badge variant="outline" className="tabular-nums">
              {historical.days} / {historical.minDays} días
            </Badge>
            {historical.averageDeliveryMinutes != null ? (
              <Badge variant="outline" className="tabular-nums">
                Entrega media {historical.averageDeliveryMinutes} min
              </Badge>
            ) : null}
            {historical.averagePickupMinutes != null ? (
              <Badge variant="outline" className="tabular-nums">
                Recogida media {historical.averagePickupMinutes} min
              </Badge>
            ) : null}
            {historical.averageHoldMinutes != null ? (
              <Badge variant="outline" className="tabular-nums">
                Retención media {historical.averageHoldMinutes} min
              </Badge>
            ) : null}
            {historical.available ? (
              <Badge variant="secondary">Calibración completa</Badge>
            ) : (
              <span>
                Se habilita con {historical.minRounds} muestras o{" "}
                {historical.minDays} días, lo que ocurra primero.
              </span>
            )}
          </div>

          {settings.source === "HISTORICAL" && !canUseHistorical ? (
            <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              Elegiste el promedio histórico, pero aún no hay datos
              suficientes: se está usando el tiempo manual.
            </p>
          ) : null}
        </div>

        {!canManage ? (
          <p className="text-xs text-muted-foreground">
            Solo administración puede cambiar los tiempos de preparación.
          </p>
        ) : null}

        {auto.error ? <FieldError>{auto.error}</FieldError> : null}
      </CardContent>
    </Card>
  )
}
