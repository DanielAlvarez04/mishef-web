import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"

import { CustomerDetailView } from "@/components/customers/customer-detail-view"
import { buttonVariants } from "@/components/ui/button"
import { apiFetch } from "@/lib/api"
import type { CustomerDetail } from "@/lib/customers"
import { isAdmin, requireAnyRole } from "@/lib/session"

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function CustomerDetailPage({ params }: PageProps) {
  const user = await requireAnyRole([
    "ADMIN",
    "SUPERVISOR",
    "CASHIER",
    "WAITER",
  ])
  const { id } = await params
  const response = await apiFetch(`/customers/${id}`)

  if (response.status === 404) notFound()

  if (!response.ok) {
    return (
      <div className="@container/main flex flex-1 items-center justify-center px-4 py-10">
        <p className="text-sm text-muted-foreground">
          No se pudo cargar el cliente.
        </p>
      </div>
    )
  }

  const customer = (await response.json()) as CustomerDetail

  return (
    <div className="@container/main flex flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <Link
        href="/customers"
        className={buttonVariants({ variant: "ghost", size: "sm" }) + " -ml-2 w-fit"}
      >
        <ArrowLeftIcon />
        Clientes
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">
          {customer.name}
        </h1>
        <p className="text-sm text-muted-foreground">{customer.email}</p>
      </div>
      <CustomerDetailView
        customer={customer}
        canManage={isAdmin(user) || user.roles.includes("SUPERVISOR")}
      />
    </div>
  )
}
