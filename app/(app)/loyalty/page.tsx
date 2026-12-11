import { GiftIcon } from "lucide-react"

import { LoyaltyProgramForm } from "@/components/loyalty/loyalty-program-form"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { apiFetch } from "@/lib/api"
import type { LoyaltyProgram, LoyaltyStats } from "@/lib/loyalty"
import { isAdmin, requireAnyRole } from "@/lib/session"

export default async function LoyaltyPage() {
  const user = await requireAnyRole(["ADMIN", "SUPERVISOR"])
  const [programResponse, statsResponse] = await Promise.all([
    apiFetch("/loyalty/program"),
    apiFetch("/loyalty/stats"),
  ])

  if (!programResponse.ok) {
    return (
      <div className="@container/main flex flex-1 items-center justify-center px-4 py-10">
        <Card className="max-w-md text-center">
          <CardHeader>
            <GiftIcon className="mx-auto size-8 text-muted-foreground" />
            <CardTitle>Fidelización no disponible</CardTitle>
            <CardDescription>
              Activa la función de fidelización para este negocio.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  const program = (await programResponse.json()) as LoyaltyProgram
  const stats = statsResponse.ok
    ? ((await statsResponse.json()) as LoyaltyStats)
    : null

  return (
    <div className="@container/main flex flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">Fidelización</h1>
        <p className="text-sm text-muted-foreground">
          Cashback configurable por negocio, tarjeta digital y canje en el POS.
        </p>
      </div>

      {stats ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Clientes" value={stats.customers.toString()} />
          <Stat
            label="Saldo pendiente"
            value={`$${stats.outstandingBalance.toFixed(2)}`}
          />
          <Stat
            label="Emitido"
            value={`$${stats.totalEarned.toFixed(2)}`}
          />
          <Stat
            label="Canjeado"
            value={`$${stats.totalRedeemed.toFixed(2)}`}
          />
        </div>
      ) : null}

      <LoyaltyProgramForm
        initial={program}
        canManage={isAdmin(user)}
      />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-1 py-4">
        <span className="text-sm text-muted-foreground">{label}</span>
        <span className="text-2xl font-semibold tabular-nums">{value}</span>
      </CardContent>
    </Card>
  )
}
