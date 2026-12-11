import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { PublicMenuView } from "@/components/public-menu/public-menu-view"
import { brandStyle } from "@/lib/brand"
import { fetchPublicMenu } from "@/lib/public-menu"
import { getTenant, getTenantDomain, getTenantSlug } from "@/lib/tenant"

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getTenant()

  return {
    title: tenant ? `Menú | ${tenant.name}` : "Menú",
    description: tenant
      ? `Carta digital de ${tenant.name}. Consulta platillos, precios y disponibilidad.`
      : "Carta digital del negocio.",
    robots: { index: true, follow: true },
  }
}

/**
 * Menú digital público.
 *
 * Accesible sin sesión en `slug.mishef.co/menu` o en el dominio propio del
 * negocio (`midominio.com/menu`). Se resuelve por host: el visitante nunca
 * elige el negocio a mano.
 */
export default async function PublicMenuPage() {
  const [tenant, slug, domain] = await Promise.all([
    getTenant(),
    getTenantSlug(),
    getTenantDomain(),
  ])

  if (!tenant) notFound()

  const data = await fetchPublicMenu({ slug, host: domain })

  if (!data) {
    return (
      <main className="mx-auto flex min-h-svh max-w-3xl flex-col items-center justify-center gap-2 px-6 text-center">
        <h1 className="text-xl font-semibold">{tenant.name}</h1>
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
        orderingEnabled={data.settings.orderingEnabled}
      />
    </main>
  )
}
