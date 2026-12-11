"use client"

import QRCode from "react-qr-code"

import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { CustomerLoyalty } from "@/lib/loyalty"

const ENTRY_LABELS: Record<string, string> = {
  EARN: "Cashback ganado",
  REDEEM: "Canje",
  EXPIRE: "Vencido",
  ADJUST: "Ajuste",
  REVERSAL: "Reversión",
}

export function CustomerLoyaltyCard({
  loyalty,
  businessName,
}: {
  loyalty: CustomerLoyalty
  businessName: string
}) {
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>{businessName}</CardTitle>
          <CardDescription>
            Presenta este código en caja para canjear tu cashback.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-4">
          <div className="flex flex-col items-center">
            <span className="text-sm text-muted-foreground">Saldo</span>
            <span className="text-4xl font-semibold tabular-nums">
              ${loyalty.account.balance.toFixed(2)}
            </span>
          </div>

          <div className="rounded-2xl bg-white p-4">
            <QRCode value={loyalty.card.token} size={180} />
          </div>

          <div className="flex flex-col items-center gap-1">
            <Badge variant="secondary" className="text-base tracking-[0.3em]">
              {loyalty.card.code}
            </Badge>
            <span className="text-xs text-muted-foreground">
              Solo el personal del negocio puede canjearlo.
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Movimientos</CardTitle>
          <CardDescription>
            {loyalty.account.lifetimeEarned.toFixed(2)} acumulado ·{" "}
            {loyalty.account.lifetimeRedeemed.toFixed(2)} canjeado
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loyalty.entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Todavía no tienes movimientos.
            </p>
          ) : (
            <div className="flex flex-col divide-y">
              {loyalty.entries.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 py-2 text-sm"
                >
                  <div className="flex flex-col">
                    <span>{ENTRY_LABELS[entry.type] ?? entry.type}</span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(entry.createdAt).toLocaleDateString("es-MX")}
                      {entry.note ? ` · ${entry.note}` : ""}
                    </span>
                  </div>
                  <span
                    className={
                      entry.amount >= 0
                        ? "font-medium text-emerald-600 tabular-nums"
                        : "font-medium text-destructive tabular-nums"
                    }
                  >
                    {entry.amount >= 0 ? "+" : ""}${entry.amount.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {loyalty.program.terms ? (
        <p className="text-center text-xs text-muted-foreground">
          {loyalty.program.terms}
        </p>
      ) : null}
    </div>
  )
}
