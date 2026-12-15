"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { Loader2Icon, WalletIcon } from "lucide-react"
import { toast } from "sonner"

import { updateBranch } from "@/app/(app)/settings/actions"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { Branch, CashMode } from "@/lib/branches"

const CASH_MODE_OPTIONS: Array<{ value: CashMode; label: string }> = [
  { value: "SHARED", label: "Caja compartida por sucursal" },
  { value: "PER_CASHIER", label: "Una caja por cajero" },
]

const CASH_MODE_DESCRIPTIONS: Record<CashMode, string> = {
  SHARED:
    "Una sola caja abierta por sucursal. Todos cobran contra ella y queda registrado quién cobró cada pago.",
  PER_CASHIER:
    "Cada cajero abre y cierra su propio turno, con su efectivo esperado, contado y diferencia.",
}

/**
 * Configuración de caja por sucursal.
 *
 * Vive como tarjeta propia en Configuración → Negocio para que el modo quede
 * visible sin entrar a editar los datos de la sucursal.
 */
export function CashSettingsCard({
  branches,
  canManage = true,
}: {
  branches: Branch[]
  canManage?: boolean
}) {
  const router = useRouter()
  const [modes, setModes] = useState<Record<string, CashMode>>({})
  const [pendingId, setPendingId] = useState<string | null>(null)

  async function changeMode(branch: Branch, next: CashMode) {
    const current = modes[branch.id] ?? branch.cashMode ?? "SHARED"

    if (next === current || pendingId !== null || !canManage) return

    setModes((prev) => ({ ...prev, [branch.id]: next }))
    setPendingId(branch.id)

    try {
      const result = await updateBranch(branch.id, { cashMode: next })

      if (!result.ok) {
        setModes((prev) => {
          const copy = { ...prev }
          delete copy[branch.id]
          return copy
        })
        toast.error(result.message ?? "No se pudo actualizar el modo de caja")
        return
      }

      toast.success(`Modo de caja de ${branch.name} actualizado`)
      router.refresh()
    } catch {
      setModes((prev) => {
        const copy = { ...prev }
        delete copy[branch.id]
        return copy
      })
      toast.error("No se pudo actualizar el modo de caja")
    } finally {
      setPendingId(null)
    }
  }

  const activeBranches = branches.filter((branch) => branch.isActive)
  const visibleBranches = branches.length > 0 ? branches : activeBranches

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <WalletIcon className="size-4 text-muted-foreground" />
          Caja
        </CardTitle>
        <CardDescription>
          Elige cómo opera la caja en cada sucursal: compartida por sucursal o
          una caja independiente por cajero.
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-4">
        {visibleBranches.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Crea una sucursal para configurar su modo de caja.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {visibleBranches.map((branch) => {
              const mode = modes[branch.id] ?? branch.cashMode ?? "SHARED"
              const pending = pendingId === branch.id

              return (
                <li
                  key={branch.id}
                  className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {branch.name}
                      {!branch.isActive ? (
                        <Badge variant="outline">Inactiva</Badge>
                      ) : null}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {CASH_MODE_DESCRIPTIONS[mode]}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {pending ? (
                      <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
                    ) : null}
                    <Select
                      value={mode}
                      onValueChange={(value) => {
                        if (value === "SHARED" || value === "PER_CASHIER") {
                          void changeMode(branch, value)
                        }
                      }}
                      items={CASH_MODE_OPTIONS}
                      disabled={!canManage || pendingId !== null}
                    >
                      <SelectTrigger
                        className="w-full sm:w-64"
                        aria-label={`Modo de caja de ${branch.name}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CASH_MODE_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        <p className="text-xs text-muted-foreground">
          El cambio aplica de inmediato a la operación de caja de la sucursal.
          Los turnos ya abiertos conservan su información y sus cobros.
        </p>
      </CardContent>
    </Card>
  )
}
