import Link from "next/link"
import { ContactIcon, SearchIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { apiFetch } from "@/lib/api"
import type { CustomerListItem, CustomerStats } from "@/lib/customers"
import { requireAnyRole } from "@/lib/session"

interface PageProps {
  searchParams: Promise<{ query?: string }>
}

export default async function CustomersPage({ searchParams }: PageProps) {
  await requireAnyRole(["ADMIN", "SUPERVISOR", "CASHIER", "WAITER"])
  const { query } = await searchParams

  const [listResponse, statsResponse] = await Promise.all([
    apiFetch(`/customers${query ? `?query=${encodeURIComponent(query)}` : ""}`),
    apiFetch("/customers/stats"),
  ])

  if (!listResponse.ok) {
    return (
      <div className="@container/main flex flex-1 items-center justify-center px-4 py-10">
        <Card className="max-w-md text-center">
          <CardHeader>
            <CardTitle>No se pudieron cargar los clientes</CardTitle>
            <CardDescription>
              La función de clientes puede estar desactivada para este negocio.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/settings" className={buttonVariants({ variant: "outline" })}>
              Ir a Configuración
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  const customers = (await listResponse.json()) as CustomerListItem[]
  const stats = statsResponse.ok
    ? ((await statsResponse.json()) as CustomerStats)
    : null

  return (
    <div className="@container/main flex flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">Clientes</h1>
        <p className="text-sm text-muted-foreground">
          Cuentas de comensales del negocio. No son usuarios del equipo ni
          cuentan para el límite del plan.
        </p>
      </div>

      {stats ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Total" value={stats.total} />
          <Stat label="Activos" value={stats.active} />
          <Stat label="Nuevos (30 días)" value={stats.createdLast30} />
          <Stat label="Con pedidos" value={stats.withOrders} />
        </div>
      ) : null}

      <form className="flex max-w-md gap-2" action="/customers">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="query"
            defaultValue={query ?? ""}
            placeholder="Buscar por nombre, correo o teléfono"
            className="pl-9"
          />
        </div>
        <Button type="submit" variant="outline">
          Buscar
        </Button>
      </form>

      <Card>
        <CardContent className="p-0">
          {customers.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
              <ContactIcon className="size-8 text-muted-foreground" />
              <p className="font-medium">Todavía no hay clientes</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                Se crearán cuando los comensales se registren desde el menú
                digital o cuando el negocio habilite el registro.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b text-left text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Cliente</th>
                    <th className="px-4 py-3 font-medium">Contacto</th>
                    <th className="px-4 py-3 font-medium">Pedidos</th>
                    <th className="px-4 py-3 font-medium">Cashback</th>
                    <th className="px-4 py-3 font-medium">Último pedido</th>
                    <th className="px-4 py-3 font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {customers.map((customer) => (
                    <tr key={customer.id} className="hover:bg-muted/40">
                      <td className="px-4 py-3">
                        <Link
                          href={`/customers/${customer.id}`}
                          className="font-medium hover:underline"
                        >
                          {customer.name}
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {customer.emailVerified ? "Correo verificado" : "Sin verificar"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div>{customer.email}</div>
                        <div className="text-xs text-muted-foreground">
                          {customer.phone ?? "Sin teléfono"}
                        </div>
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {customer.ordersCount}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        ${customer.loyaltyBalance.toFixed(2)}
                      </td>
                      <td className="px-4 py-3">
                        {customer.lastOrder ? (
                          <span className="tabular-nums">
                            ${Number(customer.lastOrder.total).toFixed(2)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {customer.status === "ACTIVE" ? (
                          <Badge variant="secondary">Activo</Badge>
                        ) : (
                          <Badge variant="destructive">Bloqueado</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-1 py-4">
        <span className="text-sm text-muted-foreground">{label}</span>
        <span className="text-2xl font-semibold tabular-nums">{value}</span>
      </CardContent>
    </Card>
  )
}
