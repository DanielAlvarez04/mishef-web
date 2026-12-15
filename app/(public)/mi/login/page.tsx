import { notFound, redirect } from "next/navigation"
import Link from "next/link"

import { CustomerAuthForm } from "@/components/customer/customer-auth-form"
import { getCurrentCustomer } from "@/lib/customer-session"
import { getTenant } from "@/lib/tenant"

const CUSTOMER_LOGIN_ERRORS: Record<string, string> = {
  google_cancelled: "Cancelaste el inicio de sesión con Google.",
  google_failed:
    "No pudimos validar tu cuenta de Google. Intenta de nuevo.",
  google_customer_blocked:
    "Tu cuenta de cliente en este negocio está bloqueada. Habla con el negocio.",
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export default async function CustomerLoginPage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const [tenant, customer, params] = await Promise.all([
    getTenant(),
    getCurrentCustomer(),
    searchParams,
  ])

  if (!tenant) notFound()
  if (customer) redirect("/mi")

  const rawError = params.error
  const errorCode = Array.isArray(rawError) ? rawError[0] : rawError
  const errorMessage = errorCode
    ? (CUSTOMER_LOGIN_ERRORS[errorCode] ??
      "No pudimos iniciar sesión con Google. Intenta de nuevo.")
    : null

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
      {errorMessage ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {errorMessage}
        </p>
      ) : null}
      <CustomerAuthForm mode="login" tenantSlug={tenant.slug} />
      <Link
        href="/mi/recover"
        className="text-center text-sm text-muted-foreground underline"
      >
        Olvidé mi contraseña
      </Link>
    </main>
  )
}
