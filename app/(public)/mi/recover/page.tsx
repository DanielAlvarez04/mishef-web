import Link from "next/link"

import { CustomerForgotForm } from "@/components/customer/customer-forgot-form"

export default function CustomerForgotPage() {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-5 py-10">
      <div className="flex flex-col gap-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">
          Recuperar contraseña
        </h1>
        <p className="text-sm text-muted-foreground">
          Te enviaremos un enlace al correo de tu cuenta.
        </p>
      </div>
      <CustomerForgotForm />
      <Link
        href="/mi/login"
        className="text-center text-sm text-muted-foreground underline"
      >
        Volver a iniciar sesión
      </Link>
    </main>
  )
}
