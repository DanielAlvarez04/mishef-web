"use client"

import * as React from "react"
import { LinkIcon, SearchIcon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { attachCustomerToOrder } from "@/lib/order-actions"
import { lookupLoyaltyCustomer } from "@/lib/loyalty-actions"
import type { LoyaltyCustomer } from "@/lib/loyalty"

/**
 * Permite vincular una cuenta abierta a un cliente desde el cobro. Es el paso
 * necesario para que un pedido hecho en POS pueda acumular o canjear cashback.
 */
export function AttachCustomerPanel({ orderId }: { orderId: string }) {
  const [query, setQuery] = React.useState("")
  const [result, setResult] = React.useState<LoyaltyCustomer | null>(null)
  const [searching, setSearching] = React.useState(false)
  const [attaching, setAttaching] = React.useState(false)
  const [message, setMessage] = React.useState<string | null>(null)

  const search = async () => {
    const value = query.trim()
    if (!value) return
    setSearching(true)
    setMessage(null)
    setResult(null)
    try {
      const response = await lookupLoyaltyCustomer(value)
      if (!response.ok) {
        setMessage(response.message ?? "No se pudo buscar al cliente")
        return
      }
      if (!response.data) {
        setMessage("No encontramos un cliente con ese dato")
        return
      }
      setResult(response.data)
    } finally {
      setSearching(false)
    }
  }

  const attach = async () => {
    if (!result) return
    setAttaching(true)
    try {
      const response = await attachCustomerToOrder(orderId, result.id)
      if (!response.ok) {
        toast.error(response.message ?? "No se pudo vincular al cliente")
        return
      }
      toast.success(`${result.name} vinculado a la cuenta`)
      window.location.reload()
    } finally {
      setAttaching(false)
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed p-3">
      <div className="flex items-center gap-2 text-sm font-medium">
        <LinkIcon className="size-4 text-primary" />
        Vincular cliente
      </div>
      <p className="text-xs text-muted-foreground">
        Busca por código de tarjeta, correo o teléfono para acumular o canjear
        cashback en esta cuenta.
      </p>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault()
                void search()
              }
            }}
            placeholder="Código, correo o teléfono"
            className="pl-9"
            aria-label="Buscar cliente"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={search}
          disabled={searching || !query.trim()}
        >
          Buscar
        </Button>
      </div>

      {message ? (
        <p className="text-xs text-muted-foreground">{message}</p>
      ) : null}

      {result ? (
        <div className="flex items-center justify-between gap-2 rounded-md bg-muted/60 p-2">
          <div className="flex flex-col">
            <span className="text-sm font-medium">{result.name}</span>
            <span className="text-xs text-muted-foreground">
              {result.email}
              {result.code ? ` · ${result.code}` : ""} · Cashback $
              {result.balance.toFixed(2)}
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={attach}
            disabled={attaching}
          >
            Vincular
          </Button>
        </div>
      ) : null}

      <p className="text-[11px] text-muted-foreground">
        Si el negocio no tiene fidelización activa, el cliente igual queda
        vinculado para su historial.
      </p>
      <Label className="sr-only">Cliente</Label>
    </div>
  )
}
