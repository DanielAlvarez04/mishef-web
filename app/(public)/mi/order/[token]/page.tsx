import Link from "next/link"
import { notFound } from "next/navigation"
import { CheckCircle2Icon, ClockIcon, UtensilsIcon } from "lucide-react"

import { CancelOrderButton } from "@/components/customer/cancel-order-button"
import { OrderTrackingLive } from "@/components/customer/order-tracking-live"
import { PayOrderButton } from "@/components/customer/pay-order-button"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { API_BASE_URL } from "@/lib/api-base"

const SERVER_API_URL = process.env.API_URL ?? API_BASE_URL

const STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: "Pendiente de pago",
  AWAITING_CONFIRMATION: "Esperando confirmación del mesero",
  PENDING: "Confirmado, en cola de cocina",
  FIRED: "En preparación",
  PREPARING: "En preparación",
  READY: "Listo para entregar",
  PICKED_UP: "En camino a tu mesa",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
}

interface Tracking {
  id: string
  status: string
  createdAt: string
  estimatedMinutes: number | null
  confirmedAt: string | null
  order: {
    id: string
    tableNumber: string | null
    status: string
    channel: string
    isTakeaway: boolean
    deliveryAddress: string | null
    total: number
  }
  items: Array<{
    id: string
    name: string
    variant: string | null
    quantity: number
    notes: string | null
    total: number
    guestName: string | null
    options: string[]
    extras: Array<{ name: string; price: number }>
  }>
  payment: {
    id: string
    method: string
    status: string
    checkoutUrl: string | null
    amount: number
    paidAt: string | null
  } | null
  transfer: {
    clabe: string | null
    bank: string | null
    accountHolder: string | null
    instructions: string | null
    reference: string
    amount: number
    status: string
  } | null
}

interface PageProps {
  params: Promise<{ token: string }>
}

export default async function CustomerOrderTrackingPage({ params }: PageProps) {
  const { token } = await params

  let tracking: Tracking | null = null
  try {
    const response = await fetch(
      `${SERVER_API_URL}/public/orders/${encodeURIComponent(token)}`,
      { cache: "no-store" }
    )
    if (response.status === 404) notFound()
    if (response.ok) tracking = (await response.json()) as Tracking
  } catch {
    tracking = null
  }

  if (!tracking) {
    return (
      <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-4 px-5 py-10 text-center">
        <h1 className="text-xl font-semibold">No encontramos tu pedido</h1>
        <p className="text-sm text-muted-foreground">
          El enlace puede haber caducado o el pedido ya no está disponible.
        </p>
        <Link href="/menu" className={buttonVariants()}>
          Volver al menú
        </Link>
      </main>
    )
  }

  const awaiting = tracking.status === "AWAITING_CONFIRMATION"
  const pendingPayment = tracking.status === "PENDING_PAYMENT"
  const cancelled = tracking.status === "CANCELLED"
  const delivered = tracking.status === "DELIVERED"
  const requiresOnlinePayment =
    tracking.order.channel === "DELIVERY" || tracking.order.isTakeaway
  const isTransfer = tracking.transfer !== null
  const preparing = ["PREPARING", "READY", "PICKED_UP", "DELIVERED"].includes(
    tracking.status
  )
  const ready = ["READY", "PICKED_UP", "DELIVERED"].includes(tracking.status)
  const steps = [
    { label: "Pedido recibido", done: true },
    { label: "Confirmado por el negocio", done: Boolean(tracking.confirmedAt) },
    { label: "En preparación", done: preparing },
    { label: "Listo", done: ready },
    {
      label:
        tracking.order.channel === "DELIVERY" ? "Entregado" : "Recogido",
      done: delivered,
    },
  ]

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-5 py-10">
      <OrderTrackingLive token={token} />
      <div className="flex flex-col items-center gap-2 text-center">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-muted">
          {cancelled ? (
            <UtensilsIcon className="size-6 text-muted-foreground" />
          ) : delivered ? (
            <CheckCircle2Icon className="size-6 text-emerald-600" />
          ) : (
            <ClockIcon className="size-6 text-muted-foreground" />
          )}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {STATUS_LABELS[tracking.status] ?? tracking.status}
        </h1>
        <p className="text-sm text-muted-foreground">
          {tracking.order.tableNumber
            ? `Mesa ${tracking.order.tableNumber}`
            : tracking.order.channel === "DELIVERY"
              ? `A domicilio${tracking.order.deliveryAddress ? ` · ${tracking.order.deliveryAddress}` : ""}`
              : "Para llevar"}
        </p>
        <Badge variant={cancelled ? "destructive" : "secondary"}>
          {pendingPayment
            ? isTransfer
              ? "Pago pendiente por transferencia"
              : "Pago pendiente con Mercado Pago"
            : awaiting
              ? "El mesero revisará tu comanda"
              : cancelled
                ? "Comanda cancelada"
                : "Comanda confirmada"}
        </Badge>
      </div>

      {!cancelled ? (
        <Card>
          <CardHeader>
            <CardTitle>Seguimiento</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {steps.map((step) => (
              <div key={step.label} className="flex items-center gap-3">
                <span
                  className={
                    step.done
                      ? "flex size-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600"
                      : "flex size-6 items-center justify-center rounded-full border text-muted-foreground"
                  }
                >
                  {step.done ? (
                    <CheckCircle2Icon className="size-4" />
                  ) : (
                    <ClockIcon className="size-4" />
                  )}
                </span>
                <span
                  className={
                    step.done
                      ? "text-sm font-medium"
                      : "text-sm text-muted-foreground"
                  }
                >
                  {step.label}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Tu pedido</CardTitle>
          <CardDescription>
            {new Date(tracking.createdAt).toLocaleString("es-MX")}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {tracking.items.map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-3">
              <div className="flex flex-col">
                <span className="font-medium">
                  {item.quantity}× {item.name}
                  {item.variant ? ` (${item.variant})` : ""}
                </span>
                {item.options.length > 0 ? (
                  <span className="text-xs text-muted-foreground">
                    {item.options.join(" · ")}
                  </span>
                ) : null}
                {item.extras.length > 0 ? (
                  <span className="text-xs text-muted-foreground">
                    Extras: {item.extras.map((extra) => extra.name).join(", ")}
                  </span>
                ) : null}
                {item.notes ? (
                  <span className="text-xs text-muted-foreground">
                    {item.notes}
                  </span>
                ) : null}
              </div>
              <span className="shrink-0 tabular-nums">
                ${item.total.toFixed(2)}
              </span>
            </div>
          ))}

          <div className="flex items-center justify-between border-t pt-3 text-lg font-semibold">
            <span>Total</span>
            <span className="tabular-nums">
              ${tracking.order.total.toFixed(2)}
            </span>
          </div>
        </CardContent>
      </Card>

      {tracking.transfer ? (
        <Card>
          <CardHeader>
            <CardTitle>Datos para transferir</CardTitle>
            <CardDescription>
              Transfiere el importe exacto e incluye la referencia del pedido.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">CLABE</span>
              <span className="text-right font-medium tabular-nums">
                {tracking.transfer.clabe ?? "No configurada"}
              </span>
            </div>
            {tracking.transfer.bank ? (
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Banco</span>
                <span className="text-right font-medium">
                  {tracking.transfer.bank}
                </span>
              </div>
            ) : null}
            {tracking.transfer.accountHolder ? (
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Titular</span>
                <span className="text-right font-medium">
                  {tracking.transfer.accountHolder}
                </span>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Importe</span>
              <span className="text-right font-medium tabular-nums">
                ${tracking.transfer.amount.toFixed(2)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Referencia</span>
              <span className="text-right font-medium">
                {tracking.transfer.reference}
              </span>
            </div>
            {tracking.transfer.instructions ? (
              <p className="text-xs text-muted-foreground">
                {tracking.transfer.instructions}
              </p>
            ) : null}
            {tracking.transfer.status === "CONFIRMED" ? (
              <Badge variant="secondary" className="w-max">
                Transferencia confirmada
              </Badge>
            ) : tracking.transfer.status === "CANCELLED" ? (
              <Badge variant="destructive" className="w-max">
                Transferencia no confirmada
              </Badge>
            ) : (
              <Badge variant="outline" className="w-max">
                Pendiente de confirmación
              </Badge>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Pago</CardTitle>
          <CardDescription>
            {tracking.payment
              ? tracking.payment.status === "CONFIRMED"
                ? "Pago confirmado."
                : tracking.payment.status === "PENDING"
                  ? isTransfer
                    ? "Pendiente de que el negocio confirme la transferencia."
                    : "Tienes un pago en línea pendiente."
                  : "El pago en línea no se completó."
              : requiresOnlinePayment
                ? "Pago pendiente."
                : "Pago al recoger o entregar en el negocio."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {tracking.payment ? (
            <>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Importe</span>
                <span className="font-medium tabular-nums">
                  ${tracking.payment.amount.toFixed(2)}
                </span>
              </div>
              {tracking.payment.status === "CONFIRMED" ? (
                <Badge variant="secondary" className="w-max">
                  Pagado
                </Badge>
              ) : tracking.payment.status === "PENDING" ||
                tracking.payment.status === "CANCELLED" ? (
                <>
                  <Badge variant="outline" className="w-max">
                    {tracking.payment.status === "PENDING"
                      ? "Pendiente"
                      : "No completado"}
                  </Badge>
                  {!cancelled && !isTransfer ? (
                    <PayOrderButton token={token} />
                  ) : null}
                </>
              ) : (
                <Badge variant="destructive" className="w-max">
                  {tracking.payment.status}
                </Badge>
              )}
            </>
          ) : requiresOnlinePayment ? (
            <>
              <Badge variant="outline" className="w-max">
                Pendiente
              </Badge>
              {!cancelled ? <PayOrderButton token={token} /> : null}
            </>
          ) : (
            <Badge variant="outline" className="w-max">
              Contra entrega
            </Badge>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2">
        {awaiting ? <CancelOrderButton token={token} /> : null}
        <Link
          href="/menu"
          className={buttonVariants({ variant: "outline" })}
        >
          Volver al menú
        </Link>
        <Link
          href="/mi/orders"
          className="text-center text-sm text-muted-foreground underline"
        >
          Ver todos mis pedidos
        </Link>
      </div>
    </main>
  )
}
