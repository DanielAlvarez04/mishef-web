"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { PaletteIcon } from "lucide-react"

import { updateOrganizationBranding } from "@/app/(app)/settings/actions"
import { AutoSaveIndicator } from "@/components/settings/auto-save-indicator"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useAutoSave } from "@/hooks/use-auto-save"
import { ORGANIZATION_THEMES } from "@/lib/themes"

export function ThemeCard({
  theme: initialTheme,
  canManage,
}: {
  theme: string
  canManage: boolean
}) {
  const router = useRouter()
  const auto = useAutoSave()
  const [theme, setTheme] = React.useState(initialTheme)

  function changeTheme(next: string) {
    if (!next || next === theme) return

    setTheme(next)

    void auto.run(() => updateOrganizationBranding({ theme: next })).then(
      (ok) => {
        if (ok) router.refresh()
      }
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PaletteIcon className="size-4" />
          Tema del panel
        </CardTitle>
        <CardDescription>Elige la apariencia del panel.</CardDescription>
        <CardAction>
          <AutoSaveIndicator status={auto.status} />
        </CardAction>
      </CardHeader>
      <CardContent>
        <Field className="max-w-64">
          <FieldLabel htmlFor="organization-theme">Tema</FieldLabel>
          <Select
            value={theme}
            onValueChange={(next) => {
              if (next) changeTheme(next)
            }}
            items={[...ORGANIZATION_THEMES]}
            disabled={!canManage}
          >
            <SelectTrigger
              id="organization-theme"
              className="w-full"
              aria-label="Tema del panel"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ORGANIZATION_THEMES.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </CardContent>
    </Card>
  )
}
