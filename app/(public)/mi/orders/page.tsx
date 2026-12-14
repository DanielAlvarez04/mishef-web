import Link from "next/link"
import { cookies } from "next/headers"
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
import { API_BASE_URL } from "@/lib/api-base"
import { getCurrentCustomer } from "@/lib/customer-session"
import {
  GUEST_ORDERS_COOKIE,
  parseGuestOrderTokens,
} from "@/lib/guest-orders"
import { getTenant } from "@/lib/tenant"

const SERVER_API_URL = process.env.API_URL ?? API_BASE_URL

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

interface GuestOrder {
  token: string
  status: string
  createdAt: string
  estimatedMinutes: number | null
  total: number
  tableNumber: string | null
  channel: string
  isTakeaway: boolean
  deliveryAddress: string | null
  items: Array<{
    name: string
    variant: string | null
    quantity: number
    total: number
  }>
  paymentStatus: string | null
}

const STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: "Pendiente de pago",
  AWAITING_CONFIRMATION: "Por confirmar",
  PENDING: "En cola",
  FIRED: "En preparación",
  PREPARING: "En preparación",
  READY: "Listo",
  PICKED_UP: "En camino",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
}

function channelLabel(order: {
  tableNumber: string | null
  channel: string
  isTakeaway: boolean
}) {
  if (order.tableNumber) return `Mesa ${order.tableNumber}`
  if (order.channel === "DELIVERY") return "A domicilio"
  if (order.isTakeaway) return "Para llevar"
  return "Mostrador"
}

async function fetchCustomerOrders(): Promise<CustomerOrder[]> {
  const response = await apiFetch("/public/customer/orders")
  return response.ok ? ((await response.json()) as CustomerOrder[]) : []
}

async function fetchGuestOrders(tokens: string[]): Promise<GuestOrder[]> {
  if (tokens.length === 0) return []

  try {
    const response = await fetch(`${SERVER_API_URL}/public/orders/track`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tokens }),
      cache: "no-store",
    })

    if (!response.ok) return []
    return (await response.json()) as GuestOrder[]
  } catch {
    return []
  }
}

export default async function CustomerOrdersPage() {
  const [tenant, customer, cookieStore] = await Promise.all([
    getTenant(),
    getCurrentCustomer(),
    cookies(),
  ])

  if (!tenant) notFound()

  const guestTokens = parseGuestOrderTokens(
    cookieStore.get(GUEST_ORDERS_COOKIE)?.value
  )
  const [customerOrders, guestOrders] = await Promise.all([
    customer ? fetchCustomerOrders() : Promise.resolve([] as CustomerOrder[]),
    fetchGuestOrders(guestTokens),
  ])

  const customerTokens = new Set(
    customerOrders
      .flatMap((order) =>
        order.rounds.map((round) => round.publicToken)
      )
      .filter((token): token is string => Boolean(token))
  )
  const guestOnly = guestOrders.filter(
    (order) => !customerTokens.has(order.token)
  )
  const hasOrders = customerOrders.length > 0 || guestOnly.length > 0

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-5 py-10">
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">{tenant.name}</span>
          <h1 className="text-2xl font-semibold tracking-tight">Mis pedidos</h1>
        </div>
        {customer ? (
          <CustomerLogoutButton />
        ) : (
          <Link
            href="/mi/login"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Iniciar sesión
          </Link>
        )}
      </header>

      {customerOrders.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-muted-foreground">
            Pedidos de tu cuenta
          </h2>
          {customerOrders.map((order) => (
            <Card key={order.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {channelLabel(order)}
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
                        href={`/mi/order/${round.publicToken}`}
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
        </section>
      ) : null}

      {guestOnly.length > 0 ? (
        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold text-muted-foreground">
              Pedidos en este dispositivo
            </h2>
            <p className="text-xs text-muted-foreground">
              Se guardan en este navegador. Crea una cuenta para conservarlos
              en tu historial.
            </p>
          </div>
          {guestOnly.map((order) => (
            <Card key={order.token}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {channelLabel({
                      tableNumber: order.tableNumber,
                      channel: order.channel,
                      isTakeaway: order.isTakeaway,
                    })}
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
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>
                    {order.items
                      .map((item) => `${item.quantity}× ${item.name}`)
                      .join(", ")}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {STATUS_LABELS[order.status] ?? order.status}
                  </span>
                </div>
                {order.deliveryAddress ? (
                  <p className="text-xs text-muted-foreground">
                    {order.deliveryAddress}
                  </p>
                ) : null}
                <div className="flex items-center justify-between gap-2">
                  {order.status === "PENDING_PAYMENT" ? (
                    <Badge variant="outline">Pago pendiente</Badge>
                  ) : (
                    <span />
                  )}
                  <Link
                    href={`/mi/order/${order.token}`}
                    className="text-xs underline"
                  >
                    Seguir
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </section>
      ) : null}

      {!hasOrders ? (
        <Card>
          <CardHeader>
            <CardTitle>
              {customer ? "Historial" : "Pedidos en este dispositivo"}
            </CardTitle>
            <CardDescription>
              {customer
                ? "Aquí aparecerán las comandas que envíes desde el menú."
                : "Aquí aparecerán los pedidos hechos desde este navegador."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              {customer
                ? "Todavía no hay pedidos en esta cuenta."
                : "Todavía no hay pedidos guardados en este navegador."}
            </p>
            <Link
              href="/menu"
              className={buttonVariants({ variant: "outline" })}
            >
              Ver el menú
            </Link>
            {!customer ? (
              <Link
                href="/mi/register"
                className={buttonVariants({ variant: "ghost" })}
              >
                Crear mi cuenta
              </Link>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Link
        href="/mi"
        className="text-center text-sm text-muted-foreground underline"
      >
        Volver a mi cuenta
      </Link>
    </main>
  )
}
