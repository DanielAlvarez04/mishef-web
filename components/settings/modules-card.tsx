"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { LayoutGridIcon } from "lucide-react"

import { setOrganizationModule } from "@/app/(app)/settings/actions"
import { AutoSaveIndicator } from "@/components/settings/auto-save-indicator"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { FieldError } from "@/components/ui/field"
import { Switch } from "@/components/ui/switch"
import { useAutoSave } from "@/hooks/use-auto-save"
import {
  FEATURE_GROUP_LABELS,
  FEATURE_PARENTS,
  MODULE_FEATURES,
  featureLabel,
  isFeatureEnabled,
  type FeatureGroup,
} from "@/lib/features"

const GROUPS: FeatureGroup[] = ["service", "application"]

/**
 * Módulos que el negocio puede activar o desactivar después del onboarding.
 *
 * Cada interruptor guarda al instante. Las funciones hijas (p. ej. Bandeja
 * Intel) solo se pueden cambiar si su función padre está activa. Al repetir el
 * onboarding, los módulos ligados a los objetivos se recalculan de nuevo.
 */
export function ModulesCard({
  features,
  canManage,
}: {
  features: Record<string, boolean>
  canManage: boolean
}) {
  const router = useRouter()
  const auto = useAutoSave()
  const [values, setValues] = React.useState(features)

  const pending = auto.status === "saving"

  function toggle(key: string, enabled: boolean) {
    if (!canManage || pending || values[key] === enabled) return

    setValues((current) => ({ ...current, [key]: enabled }))

    void auto
      .run(() => setOrganizationModule(key, enabled))
      .then((ok) => {
        if (ok) {
          router.refresh()
          return
        }
        setValues(features)
      })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <LayoutGridIcon className="size-4" />
          Módulos del negocio
        </CardTitle>
        <CardDescription>
          Activa o desactiva las funciones que usa tu negocio. Si vuelves a
          hacer el onboarding, los módulos ligados a tus objetivos se aplican
          de nuevo.
        </CardDescription>
        <CardAction>
          <AutoSaveIndicator status={auto.status} />
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        {GROUPS.map((group) => {
          const modules = MODULE_FEATURES.filter(
            (feature) => feature.group === group
          )

          if (modules.length === 0) return null

          return (
            <section key={group} className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {FEATURE_GROUP_LABELS[group]}
              </h3>
              <div className="flex flex-col divide-y rounded-lg border">
                {modules.map((feature) => {
                  const enabled = isFeatureEnabled(values, feature.key)
                  const parent = FEATURE_PARENTS[feature.key]
                  const parentEnabled = parent
                    ? isFeatureEnabled(values, parent)
                    : true
                  const blocked = !parentEnabled

                  return (
                    <div
                      key={feature.key}
                      className="flex items-center justify-between gap-4 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-sm font-medium">
                          {feature.label}
                        </span>
                        {feature.description ? (
                          <span className="text-xs text-muted-foreground">
                            {feature.description}
                          </span>
                        ) : blocked && parent ? (
                          <span className="text-xs text-muted-foreground">
                            Requiere {featureLabel(parent)}
                          </span>
                        ) : null}
                      </div>
                      <Switch
                        checked={enabled}
                        onCheckedChange={(checked) =>
                          toggle(feature.key, checked)
                        }
                        disabled={!canManage || pending || blocked}
                        aria-label={`Activar ${feature.label}`}
                      />
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })}

        {!canManage ? (
          <p className="text-xs text-muted-foreground">
            Solo administración puede cambiar los módulos del negocio.
          </p>
        ) : null}

        {auto.error ? <FieldError>{auto.error}</FieldError> : null}
      </CardContent>
    </Card>
  )
}
