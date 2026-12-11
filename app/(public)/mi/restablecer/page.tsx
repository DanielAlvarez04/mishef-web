import Link from "next/link"

import { CustomerResetForm } from "@/components/customer/customer-reset-form"
import { buttonVariants } from "@/components/ui/button"

interface PageProps {
  searchParams: Promise<{ token?: string }>
}

export default async function CustomerResetPage({ searchParams }: PageProps) {
  const { token } = await searchParams

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-5 py-10">
      <div className="flex flex-col gap-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">
          Restablecer contraseña
        </h1>
        <p className="text-sm text-muted-foreground">
          Elige una contraseña nueva para tu cuenta.
        </p>
      </div>

      {token ? (
        <CustomerResetForm token={token} />
      ) : (
        <div className="flex flex-col gap-3 text-center">
          <p className="text-sm text-destructive">
            El enlace no incluye un token válido.
          </p>
          <Link href="/mi/recuperar" className={buttonVariants({ variant: "outline" })}>
            Solicitar otro enlace
          </Link>
        </div>
      )}
    </main>
  )
}
