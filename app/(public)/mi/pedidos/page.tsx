import Link from "next/link"
import { notFound } from "next/navigation"

import { CustomerLogoutButton } from "@/components/customer/customer-logout-button"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { apiFetch } from "@/lib/api"
import { requireCustomer } from "@/lib/customer-session"
import { getTenant } from "@/lib/tenant"

interface CustomerOrder {
  id: string
  ticketUid: string | null
  tableNumber: string | null
  status: string
  total: number
  channel: string
  isTakeaway: boolean
  deliveryAddress: string | null
  createdAt: string
  rounds: Array<{
    id: string
    status: string
    publicToken: string | null
    createdAt: string
    items: Array<{ name: string; quantity: number }>
  }>
}

const STATUS_LABELS: Record<string, string> = {
  AWAITING_CONFIRMATION: "Por confirmar",
  PENDING: "En cola",
  FIRED: "En preparación",
  PREPARING: "En preparación",
  READY: "Listo",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
}

export default async function CustomerOrdersPage() {
  const tenant = await getTenant()
  if (!tenant) notFound()
  await requireCustomer()

  const response = await apiFetch("/public/customer/orders")
  const orders = response.ok
    ? ((await response.json()) as CustomerOrder[])
    : []

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-5 py-10">
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">{tenant.name}</span>
          <h1 className="text-2xl font-semibold tracking-tight">Mis pedidos</h1>
        </div>
        <CustomerLogoutButton />
      </header>

      {orders.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Historial</CardTitle>
            <CardDescription>
              Aquí aparecerán las comandas que envíes desde el QR de mesa.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              Todavía no hay pedidos en esta cuenta.
            </p>
            <Link href="/menu" className={buttonVariants({ variant: "outline" })}>
              Ver el menú
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {orders.map((order) => (
            <Card key={order.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {order.tableNumber
                      ? `Mesa ${order.tableNumber}`
                      : order.channel === "DELIVERY"
                        ? "Domicilio"
                        : "Para recoger"}
                  </CardTitle>
                  <Badge variant="secondary">
                    ${order.total.toFixed(2)}
                  </Badge>
                </div>
                <CardDescription>
                  {new Date(order.createdAt).toLocaleString("es-MX")}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                {order.rounds.map((round) => (
                  <div
                    key={round.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-sm"
                  >
                    <div className="flex flex-col">
                      <span>
                        {round.items
                          .map((item) => `${item.quantity}× ${item.name}`)
                          .join(", ")}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {STATUS_LABELS[round.status] ?? round.status}
                      </span>
                    </div>
                    {round.publicToken ? (
                      <Link
                        href={`/mi/pedido/${round.publicToken}`}
                        className="text-xs underline"
                      >
                        Seguir
                      </Link>
                    ) : null}
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Link
        href="/mi"
        className="text-center text-sm text-muted-foreground underline"
      >
        Volver a mi cuenta
      </Link>
    </main>
  )
}
