import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { PublicMenuView } from "@/components/public-menu/public-menu-view"
import { brandStyle } from "@/lib/brand"
import { fetchPublicMenu, fetchPublicTable } from "@/lib/public-menu"
import { getTenantDomain, getTenantSlug } from "@/lib/tenant"

interface PageProps {
  params: Promise<{ token: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params
  const table = await fetchPublicTable(token)

  return {
    title: table ? `Mesa ${table.table.number} | ${table.organization.name}` : "Mesa",
    robots: { index: false, follow: false },
  }
}

/**
 * QR de mesa: resuelve la mesa por token y muestra la carta con el contexto
 * necesario para pedir. El token no expone el número de mesa ni la sucursal
 * hasta que la API lo valida.
 */
export default async function PublicTablePage({ params }: PageProps) {
  const { token } = await params
  const [table, slug, host] = await Promise.all([
    fetchPublicTable(token),
    getTenantSlug(),
    getTenantDomain(),
  ])

  if (!table) notFound()

  const data = await fetchPublicMenu({
    slug: slug ?? table.organization.slug,
    host,
  })

  if (!data) {
    return (
      <main className="mx-auto flex min-h-svh max-w-3xl flex-col items-center justify-center gap-2 px-6 text-center">
        <h1 className="text-xl font-semibold">{table.organization.name}</h1>
        <p className="text-sm text-muted-foreground">
          Este negocio todavía no publicó su menú digital.
        </p>
      </main>
    )
  }

  return (
    <main
      className="mx-auto flex min-h-svh w-full max-w-3xl flex-col"
      style={brandStyle(data.organization.brandColor)}
    >
      <PublicMenuView
        data={data}
        tableNumber={table.table.number}
        tableToken={token}
        orderingEnabled={table.settings.tableOrderingEnabled}
      />
    </main>
  )
}
