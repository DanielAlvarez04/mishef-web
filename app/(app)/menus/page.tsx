import { TriangleAlertIcon } from "lucide-react"

import { MenusClient } from "@/components/menus/menus-client"
import { DigitalMenuSettingsView } from "@/components/settings/digital-menu-settings-view"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { apiFetch } from "@/lib/api"
import { requestOrigin } from "@/lib/app-origin"
import { canManageCatalog, type ArticleListItem } from "@/lib/catalog"
import type { DigitalMenuOverview } from "@/lib/digital-menu"
import type { Menu } from "@/lib/menus"
import { isAdmin, requireAnyRole } from "@/lib/session"
import { getTenantDomain, getTenantSlug } from "@/lib/tenant"

const TENANT_DOMAIN = process.env.NEXT_PUBLIC_TENANT_DOMAIN ?? "mishef.co"

type SearchParams = Promise<{ tab?: string }>

export default async function MenusPage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const user = await requireAnyRole([
    "ADMIN",
    "WAITER",
    "INVENTORY_MANAGER",
  ])
  const { tab } = await searchParams

  const [menusResponse, itemsResponse, digitalResponse, slug, domain] =
    await Promise.all([
      apiFetch("/catalog/menus?includeInactive=true"),
      apiFetch("/catalog/items?includeInactive=true"),
      isAdmin(user) ? apiFetch("/digital-menu") : Promise.resolve(null),
      getTenantSlug(),
      getTenantDomain(),
    ])

  if (!menusResponse.ok || !itemsResponse.ok) {
    return (
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <Card className="max-w-md text-center">
          <CardHeader className="items-center">
            <TriangleAlertIcon className="size-6 text-destructive" />
            <CardTitle>No se pudieron cargar los menús</CardTitle>
            <CardDescription>
              La API no respondió correctamente. Comprueba que está en marcha e
              inténtalo de nuevo.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  const [menus, items] = await Promise.all([
    menusResponse.json() as Promise<Menu[]>,
    itemsResponse.json() as Promise<ArticleListItem[]>,
  ])

  const publicOrigin =
    process.env.NODE_ENV === "production"
      ? domain
        ? `https://${domain}`
        : slug
          ? `https://${slug}.${TENANT_DOMAIN}`
          : await requestOrigin()
      : (await requestOrigin()) ||
        (slug ? `https://${slug}.${TENANT_DOMAIN}` : "")

  const digital =
    digitalResponse?.ok === true
      ? ((await digitalResponse.json()) as DigitalMenuOverview)
      : null

  return (
    <MenusClient
      menus={menus}
      items={items}
      canManage={canManageCatalog(user.roles)}
      digital={
        digital ? (
          <DigitalMenuSettingsView
            overview={digital}
            publicOrigin={publicOrigin}
          />
        ) : undefined
      }
      initialTab={tab === "digital" ? "digital" : undefined}
    />
  )
}
