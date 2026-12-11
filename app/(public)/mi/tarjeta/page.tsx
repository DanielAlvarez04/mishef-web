import Link from "next/link"
import { notFound } from "next/navigation"

import { CustomerLogoutButton } from "@/components/customer/customer-logout-button"
import { CustomerLoyaltyCard } from "@/components/customer/customer-loyalty-card"
import { buttonVariants } from "@/components/ui/button"
import { apiFetch } from "@/lib/api"
import { requireCustomer } from "@/lib/customer-session"
import type { CustomerLoyalty } from "@/lib/loyalty"
import { getTenant } from "@/lib/tenant"

export default async function CustomerCardPage() {
  const tenant = await getTenant()
  if (!tenant) notFound()
  await requireCustomer()

  const response = await apiFetch("/public/customer/loyalty")
  const loyalty = response.ok
    ? ((await response.json()) as CustomerLoyalty)
    : null

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-5 py-10">
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">{tenant.name}</span>
          <h1 className="text-2xl font-semibold tracking-tight">Mi tarjeta</h1>
        </div>
        <CustomerLogoutButton />
      </header>

      {loyalty?.program.enabled ? (
        <CustomerLoyaltyCard loyalty={loyalty} businessName={tenant.name} />
      ) : (
        <div className="flex flex-col gap-3 rounded-xl border border-dashed p-6 text-center">
          <p className="text-sm text-muted-foreground">
            El programa de cashback todavía no está activo en este negocio.
          </p>
          <Link href="/mi/pedidos" className={buttonVariants({ variant: "outline" })}>
            Ver mis pedidos
          </Link>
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
