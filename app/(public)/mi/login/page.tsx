import { notFound, redirect } from "next/navigation"
import Link from "next/link"

import { CustomerAuthForm } from "@/components/customer/customer-auth-form"
import { getCurrentCustomer } from "@/lib/customer-session"
import { getTenant } from "@/lib/tenant"

export default async function CustomerLoginPage() {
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
          Entrar a {tenant.name}
        </h1>
        <p className="text-sm text-muted-foreground">
          Usa el correo con el que te registraste.
        </p>
      </div>
      <CustomerAuthForm mode="login" />
      <Link
        href="/mi/recuperar"
        className="text-center text-sm text-muted-foreground underline"
      >
        Olvidé mi contraseña
      </Link>
    </main>
  )
}
