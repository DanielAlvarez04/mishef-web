import { notFound, redirect } from "next/navigation"
import Link from "next/link"

import { CustomerAuthForm } from "@/components/customer/customer-auth-form"
import { getCurrentCustomer } from "@/lib/customer-session"
import { getTenant } from "@/lib/tenant"

export default async function CustomerRegisterPage() {
  const [tenant, customer] = await Promise.all([
    getTenant(),
    getCurrentCustomer(),
  ])

  if (!tenant) notFound()
  if (customer) redirect("/mi")

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-5 py-10">
      <div className="flex flex-col gap-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">
          Crea tu cuenta en {tenant.name}
        </h1>
        <p className="text-sm text-muted-foreground">
          Guarda tus pedidos y acumula cashback en este negocio.
        </p>
      </div>
      <CustomerAuthForm mode="register" />
      <p className="text-center text-xs text-muted-foreground">
        Al crear tu cuenta aceptas el{" "}
        <Link href="/privacidad" className="underline">
          aviso de privacidad
        </Link>{" "}
        y los{" "}
        <Link href="/terminos" className="underline">
          términos
        </Link>
        .
      </p>
    </main>
  )
}
