import Link from "next/link"
import { cookies } from "next/headers"
import { notFound } from "next/navigation"
import {
  CreditCardIcon,
  ReceiptTextIcon,
  UserIcon,
} from "lucide-react"

import { CustomerLogoutButton } from "@/components/customer/customer-logout-button"
import { buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { getCurrentCustomer } from "@/lib/customer-session"
import {
  GUEST_ORDERS_COOKIE,
  parseGuestOrderTokens,
} from "@/lib/guest-orders"
import { getTenant } from "@/lib/tenant"

export default async function CustomerHomePage() {
  const [tenant, customer, cookieStore] = await Promise.all([
    getTenant(),
    getCurrentCustomer(),
    cookies(),
  ])

  if (!tenant) notFound()

  const guestTokens = parseGuestOrderTokens(
    cookieStore.get(GUEST_ORDERS_COOKIE)?.value
  )

  if (!customer) {
    return (
      <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-5 py-10">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-muted">
            <UserIcon className="size-6 text-muted-foreground" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {tenant.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            Crea tu cuenta para guardar tus pedidos y acumular cashback.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Link href="/mi/register" className={buttonVariants()}>
            Crear mi cuenta
          </Link>
          <Link
            href="/mi/login"
            className={buttonVariants({ variant: "outline" })}
          >
            Ya tengo cuenta
          </Link>
        </div>
        {guestTokens.length > 0 ? (
          <Link
            href="/mi/orders"
            className={buttonVariants({ variant: "outline" })}
          >
            Ver pedidos en este dispositivo
          </Link>
        ) : null}
        <Link
          href="/menu"
          className="text-center text-sm text-muted-foreground underline"
        >
          Ver el menú
        </Link>
      </main>
    )
  }

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-5 py-10">
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">
            {tenant.name}
          </span>
          <h1 className="text-2xl font-semibold tracking-tight">
            Hola, {customer.name.split(" ")[0]}
          </h1>
        </div>
        <CustomerLogoutButton />
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Tu cuenta</CardTitle>
          <CardDescription>{customer.email}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Link
            href="/mi/orders"
            className="flex items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50"
          >
            <ReceiptTextIcon className="size-5 text-muted-foreground" />
            <div className="flex flex-col">
              <span className="font-medium">Mis pedidos</span>
              <span className="text-sm text-muted-foreground">
                Historial y estado de tus comandas.
              </span>
            </div>
          </Link>
          <Link
            href="/mi/card"
            className="flex items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50"
          >
            <CreditCardIcon className="size-5 text-muted-foreground" />
            <div className="flex flex-col">
              <span className="font-medium">Mi tarjeta</span>
              <span className="text-sm text-muted-foreground">
                Saldo de cashback y código para el negocio.
              </span>
            </div>
          </Link>
        </CardContent>
      </Card>

      <Link
        href="/menu"
        className={buttonVariants({ variant: "outline" })}
      >
        Ver el menú
      </Link>
    </main>
  )
}
