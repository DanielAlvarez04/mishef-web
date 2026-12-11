import { redirect } from "next/navigation"

import { IntelView, type IntelTab } from "@/components/intel/intel-view"
import { apiFetch } from "@/lib/api"
import type { AnomalyResponse } from "@/lib/anomalies"
import type { Category, ItemListItem } from "@/lib/catalog"
import { isFeatureEnabled } from "@/lib/features"
import { getEffectiveFeatures } from "@/lib/features-server"
import type { CatalogProposal } from "@/lib/forecast"
import type { IntelConfig, IntelNotification } from "@/lib/intel"
import { requireUser } from "@/lib/session"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

async function readJson<T>(response: Response | null): Promise<T | null> {
  if (!response?.ok) return null

  try {
    return (await response.json()) as T
  } catch {
    return null
  }
}

export default async function IntelPage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const user = await requireUser()
  const params = await searchParams
  const initialTab =
    typeof params.tab === "string" ? params.tab : undefined
  const features = await getEffectiveFeatures()

  const canUseChat = user.roles.some((role) =>
    ["ADMIN", "SUPERVISOR", "INVENTORY_MANAGER"].includes(role)
  )
  const canUseAnomalies = user.roles.some((role) =>
    ["ADMIN", "CASHIER", "SUPERVISOR", "INVENTORY_MANAGER"].includes(role)
  )
  const canUseCatalogAi = user.roles.some((role) =>
    ["ADMIN", "INVENTORY_MANAGER"].includes(role)
  )

  const chatEnabled = canUseChat && isFeatureEnabled(features, "intel")
  const inboxEnabled =
    canUseChat && isFeatureEnabled(features, "intel.notifications")
  const anomaliesEnabled =
    canUseAnomalies && isFeatureEnabled(features, "intel.anomalies")
  const catalogAiEnabled =
    canUseCatalogAi && isFeatureEnabled(features, "catalog.ai")

  const tabs: IntelTab[] = []
  if (chatEnabled) tabs.push("copiloto")
  if (inboxEnabled) tabs.push("bandeja")
  if (anomaliesEnabled) tabs.push("anomalias")
  if (catalogAiEnabled) tabs.push("catalogo")

  if (tabs.length === 0) {
    redirect("/dashboard")
  }

  const [
    configResponse,
    notificationsResponse,
    anomaliesResponse,
    itemsResponse,
    categoriesResponse,
    proposalsResponse,
  ] = await Promise.all([
    chatEnabled ? apiFetch("/intel/config") : Promise.resolve(null),
    inboxEnabled
      ? apiFetch("/intel/notifications?limit=50")
      : Promise.resolve(null),
    anomaliesEnabled ? apiFetch("/intel/anomalies") : Promise.resolve(null),
    catalogAiEnabled
      ? apiFetch("/catalog/items?includeInactive=true&includeArchived=false")
      : Promise.resolve(null),
    catalogAiEnabled
      ? apiFetch("/catalog/categories?kind=article")
      : Promise.resolve(null),
    catalogAiEnabled
      ? apiFetch("/intel/catalog/proposals")
      : Promise.resolve(null),
  ])

  const config = await readJson<IntelConfig>(configResponse)
  const notifications =
    (await readJson<IntelNotification[]>(notificationsResponse)) ?? []
  const anomalies = await readJson<AnomalyResponse>(anomaliesResponse)
  const items = (await readJson<ItemListItem[]>(itemsResponse)) ?? []
  const categories = (await readJson<Category[]>(categoriesResponse)) ?? []
  const proposals =
    (await readJson<CatalogProposal[]>(proposalsResponse)) ?? []

  return (
    <IntelView
      tabs={tabs}
      initialTab={initialTab}
      config={config}
      notifications={notifications}
      anomalies={anomalies}
      catalogAi={
        catalogAiEnabled
          ? {
              items: items.map((item) => ({
                id: item.id,
                name: item.name,
                description: item.description,
                category: item.category
                  ? { id: item.category.id, name: item.category.name }
                  : null,
              })),
              categories: categories.map((category) => ({
                id: category.id,
                name: category.name,
              })),
              initialProposals: proposals,
            }
          : null
      }
    />
  )
}
