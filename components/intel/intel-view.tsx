"use client"

import dynamic from "next/dynamic"
import { useEffect } from "react"

import type { AiCategory, AiItem } from "@/components/catalog/catalog-ai-client"
import { AnomaliesView } from "@/components/intel/anomalies-view"
import { IntelChatPanel } from "@/components/intel/chat-panel"
import { NotificationList } from "@/components/intel/notification-list"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { usePersistentTab } from "@/hooks/use-persistent-tab"
import type { AnomalyResponse } from "@/lib/anomalies"
import type { CatalogProposal } from "@/lib/forecast"
import type { IntelConfig, IntelNotification } from "@/lib/intel"

export type IntelTab = "copiloto" | "bandeja" | "anomalias" | "catalogo"

const CatalogAiClient = dynamic(
  () =>
    import("@/components/catalog/catalog-ai-client").then(
      (mod) => mod.CatalogAiClient
    ),
  { ssr: false }
)

/**
 * Página única de Intel.
 *
 * Las pestañas se calculan en el servidor según rol y funciones activas; así
 * Bandeja, Anomalías y Catálogo IA no necesitan entradas propias en el sidebar.
 */
export function IntelView({
  tabs,
  initialTab,
  config,
  notifications,
  anomalies,
  catalogAi,
}: {
  tabs: IntelTab[]
  /** Pestaña solicitada desde una ruta antigua (`?tab=`). */
  initialTab?: string
  config: IntelConfig | null
  notifications: IntelNotification[]
  anomalies: AnomalyResponse | null
  catalogAi: {
    items: AiItem[]
    categories: AiCategory[]
    initialProposals: CatalogProposal[]
  } | null
}) {
  const [tab, setTab] = usePersistentTab(
    "intel-tab",
    tabs,
    tabs[0] ?? "copiloto"
  )

  useEffect(() => {
    if (initialTab && (tabs as readonly string[]).includes(initialTab)) {
      setTab(initialTab as IntelTab)
    }
  }, [initialTab, tabs, setTab])

  return (
    <div className="@container/main flex flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight">Intel</h1>
        <p className="text-sm text-muted-foreground">
          El copiloto de tu negocio: preguntas con datos reales y respuestas
          explicables.
        </p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          {tabs.includes("copiloto") ? (
            <TabsTrigger value="copiloto">Copiloto</TabsTrigger>
          ) : null}
          {tabs.includes("bandeja") ? (
            <TabsTrigger value="bandeja">Bandeja</TabsTrigger>
          ) : null}
          {tabs.includes("anomalias") ? (
            <TabsTrigger value="anomalias">Anomalías</TabsTrigger>
          ) : null}
          {tabs.includes("catalogo") ? (
            <TabsTrigger value="catalogo">Catálogo IA</TabsTrigger>
          ) : null}
        </TabsList>

        {tabs.includes("copiloto") ? (
          <TabsContent value="copiloto">
            <IntelChatPanel
              configured={config?.configured ?? false}
              enabled={config?.enabled ?? false}
              models={config?.models ?? []}
            />
          </TabsContent>
        ) : null}

        {tabs.includes("bandeja") ? (
          <TabsContent value="bandeja">
            <NotificationList notifications={notifications} />
          </TabsContent>
        ) : null}

        {tabs.includes("anomalias") ? (
          <TabsContent value="anomalias">
            <AnomaliesView data={anomalies} />
          </TabsContent>
        ) : null}

        {tabs.includes("catalogo") && catalogAi ? (
          <TabsContent value="catalogo">
            <CatalogAiClient
              items={catalogAi.items}
              categories={catalogAi.categories}
              initialProposals={catalogAi.initialProposals}
            />
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  )
}
