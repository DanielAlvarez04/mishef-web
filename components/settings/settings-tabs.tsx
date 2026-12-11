"use client"

import { useEffect, useMemo, type ReactNode } from "react"
import {
  Building2Icon,
  ChefHatIcon,
  CookingPotIcon,
  CreditCardIcon,
  MapIcon,
  PackageIcon,
  PaletteIcon,
  UserIcon,
} from "lucide-react"

import { useFeature } from "@/components/features-provider"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { usePersistentTab } from "@/hooks/use-persistent-tab"

const SETTINGS_TABS = [
  "account",
  "business",
  "salon",
  "payments",
  "catalog",
  "kitchen",
  "inventory",
  "personalization",
] as const

/**
 * Pestañas laterales de Configuración.
 *
 * Es un componente de cliente porque las tabs usan Base UI; el contenido se
 * renderiza en el servidor y llega como props.
 */
export function SettingsTabs({
  account,
  business,
  salon,
  payments,
  catalog,
  kitchen,
  inventory,
  personalization,
  initialTab,
  canManage = false,
}: {
  account: ReactNode
  business: ReactNode
  salon: ReactNode
  payments: ReactNode
  catalog: ReactNode
  kitchen: ReactNode
  inventory: ReactNode
  personalization: ReactNode
  /** Pestaña que debe abrirse al entrar (p. ej. al volver de Mercado Pago). */
  initialTab?: (typeof SETTINGS_TABS)[number]
  /** Solo el ADMIN ve las pestañas de negocio; el resto ve su cuenta. */
  canManage?: boolean
}) {
  const catalogEnabled = useFeature("catalog")
  const kitchenEnabled = useFeature("kitchen")
  const inventoryEnabled = useFeature("inventory")
  const visibleTabs = useMemo<readonly (typeof SETTINGS_TABS)[number][]>(() => {
    if (!canManage) return ["account"]

    return SETTINGS_TABS.filter((item) => {
      if (item === "catalog") return catalogEnabled
      if (item === "kitchen") return kitchenEnabled
      if (item === "inventory") return inventoryEnabled
      return true
    })
  }, [canManage, catalogEnabled, kitchenEnabled, inventoryEnabled])

  const [tab, setTab] = usePersistentTab(
    "settings-tab",
    visibleTabs,
    "account"
  )

  useEffect(() => {
    if (initialTab) setTab(initialTab)
  }, [initialTab, setTab])

  return (
    <Tabs
      value={tab}
      onValueChange={setTab}
      className="gap-4"
    >
      <TabsList
        aria-label="Secciones de configuración"
        className="max-w-full"
      >
        <TabsTrigger value="account">
          <UserIcon className="size-4" />
          Cuenta
        </TabsTrigger>
        {canManage ? (
          <>
            <TabsTrigger value="business">
              <Building2Icon className="size-4" />
              Negocio
            </TabsTrigger>
            <TabsTrigger value="salon">
              <MapIcon className="size-4" />
              Salón
            </TabsTrigger>
            <TabsTrigger value="payments">
              <CreditCardIcon className="size-4" />
              Pagos
            </TabsTrigger>
            {catalogEnabled ? (
              <TabsTrigger value="catalog" data-tour="settings-tab-catalog">
                <CookingPotIcon className="size-4" />
                Catálogo
              </TabsTrigger>
            ) : null}
            {kitchenEnabled ? (
              <TabsTrigger value="kitchen">
                <ChefHatIcon className="size-4" />
                Cocina
              </TabsTrigger>
            ) : null}
            {inventoryEnabled ? (
              <TabsTrigger value="inventory">
                <PackageIcon className="size-4" />
                Inventario
              </TabsTrigger>
            ) : null}
            <TabsTrigger value="personalization">
              <PaletteIcon className="size-4" />
              Personalización
            </TabsTrigger>
          </>
        ) : null}
      </TabsList>

      <TabsContent value="account" className="flex min-w-0 flex-col gap-6">
        {account}
      </TabsContent>
      <TabsContent value="business" className="flex min-w-0 flex-col gap-6">
        {business}
      </TabsContent>
      <TabsContent value="salon" className="flex min-w-0 flex-col gap-6">
        {salon}
      </TabsContent>
      <TabsContent value="payments" className="flex min-w-0 flex-col gap-6">
        {payments}
      </TabsContent>
      {catalogEnabled ? (
        <TabsContent
          value="catalog"
          keepMounted
          className="flex min-w-0 flex-col gap-6"
        >
          {catalog}
        </TabsContent>
      ) : null}
      {kitchenEnabled ? (
        <TabsContent
          value="kitchen"
          className="flex min-w-0 flex-col gap-6"
        >
          {kitchen}
        </TabsContent>
      ) : null}
      {inventoryEnabled ? (
        <TabsContent
          value="inventory"
          // Mantiene la selección de insumos al cambiar de pestaña.
          keepMounted
          className="flex min-w-0 flex-col gap-6"
        >
          {inventory}
        </TabsContent>
      ) : null}
      <TabsContent
        value="personalization"
        className="flex min-w-0 flex-col gap-6"
      >
        {personalization}
      </TabsContent>
    </Tabs>
  )
}
