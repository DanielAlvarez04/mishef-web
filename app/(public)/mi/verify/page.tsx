import Link from "next/link"

import { buttonVariants } from "@/components/ui/button"
import { API_BASE_URL } from "@/lib/api-base"

const SERVER_API_URL = process.env.API_URL ?? API_BASE_URL

interface PageProps {
  searchParams: Promise<{ token?: string }>
}

export default async function CustomerVerifyPage({ searchParams }: PageProps) {
  const { token } = await searchParams

  let ok = false
  let message = "El enlace no incluye un token válido."

  if (token) {
    try {
      const response = await fetch(
        `${SERVER_API_URL}/public/customer/verify-email`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
          },
          body: JSON.stringify({ token }),
          cache: "no-store",
        }
      )

      ok = response.ok
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          message?: string
        } | null
        message = data?.message ?? "El enlace caducó o ya se usó."
      }
    } catch {
      message = "No pudimos verificar el correo. Inténtalo de nuevo."
    }
  }

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-5 py-10 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">
        {ok ? "Correo verificado" : "No pudimos verificar tu correo"}
      </h1>
      <p className="text-sm text-muted-foreground">
        {ok
          ? "Tu cuenta quedó verificada. Ya puedes usar el menú y tus pedidos."
          : message}
      </p>
      <Link href="/mi" className={buttonVariants()}>
        Ir a mi cuenta
      </Link>
    </main>
  )
}
