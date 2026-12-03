import {
  CheckCircle2Icon,
  CircleAlertIcon,
} from "lucide-react"
import { BusinessCard } from "@/components/settings/business-card"
import { LocationCard } from "@/components/settings/location-card"
import {
  KitchenPrepCard,
} from "@/components/settings/kitchen-settings-card"
import { KitchenConfigCard } from "@/components/settings/kitchen-config-card"
import { SalonSettings } from "@/components/settings/salon-settings"
import { BranchesCard } from "@/components/settings/branches-card"
import { PosDevicesCard } from "@/components/settings/pos-devices-card"
import { PosDisplaysCard } from "@/components/settings/pos-displays-card"
import { PosPinCard } from "@/components/settings/pos-pin-card"
import { FiscalCard } from "@/components/settings/fiscal-card"
import { MercadoPagoCard } from "@/components/settings/mercadopago-card"
import { CatalogCategoriesCard } from "@/components/settings/catalog-categories-card"
import { CoreOptionGroupsCard } from "@/components/settings/core-option-groups-card"
import { CoreProductsCard } from "@/components/settings/core-products-card"
import { InventoryPreferencesCard } from "@/components/settings/inventory-preferences-card"
import { SettingsTabs } from "@/components/settings/settings-tabs"
import { PasswordCard } from "@/components/settings/password-card"
import { AccountCard } from "@/components/settings/account-card"
import { SessionCard, type AuthSessionInfo } from "@/components/settings/session-card"
import { TaxSettingsCard } from "@/components/settings/tax-settings-card"
import { UnitsCard } from "@/components/settings/units-card"
import { ThemeCard } from "@/components/settings/theme-card"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { API_BASE_URL } from "@/lib/api-base"
import { apiFetch } from "@/lib/api"
import { googleLinkNotice } from "@/lib/auth-errors"
import { getActiveBranch } from "@/lib/branch-server"
import type { Branch } from "@/lib/branches"
import { MAX_ACTIVE_BRANCHES } from "@/lib/branches"
import type { Subscription } from "@/lib/billing"
import {
  canManageCatalog,
  canManageInventory,
  type Category,
  type Ingredient,
  type IngredientCategory,
  type IngredientLocation,
  type OptionGroupPreset,
} from "@/lib/catalog"
import { isAdmin, requireUser } from "@/lib/session"
import type { FiscalProfile } from "@/lib/fiscal"
import type { KitchenSettings } from "@/lib/kitchen"
import type { KitchenConfig } from "@/lib/kitchen-config"
import type { DiningTable, DiningZone } from "@/lib/tables"
import type { MercadoPagoStatus } from "@/lib/mercadopago"
import type { PosPairedDevice } from "@/lib/pos-device"
import type { PosDisplayInfo } from "@/lib/pos-display"
import type { StorageUsage } from "@/lib/storage"
import { cn } from "cn"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function Notice({
  tone,
  message,
}: {
  tone: "success" | "warning" | "error"
  message: string
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-xl border px-4 py-3 text-sm",
        tone === "success"
          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          : tone === "warning"
            ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
            : "border-destructive/40 bg-destructive/10 text-destructive"
      )}
    >
      {tone === "success" ? (
        <CheckCircle2Icon className="mt-0.5 size-4 shrink-0" />
      ) : (
        <CircleAlertIcon className="mt-0.5 size-4 shrink-0" />
      )}
      <p>{message}</p>
    </div>
  )
}

/** Mensajes del callback OAuth de Mercado Pago (`/settings?mp=...`). */
function mercadoPagoNotice(
  code: string | undefined
): { tone: "success" | "warning" | "error"; message: string } | null {
  if (!code) return null

  switch (code) {
    case "connected":
      return {
        tone: "success",
        message:
          "Mercado Pago conectado. Sincronizamos las terminales de la cuenta.",
      }
    case "connected_same":
      return {
        tone: "warning",
        message:
          "Se conectó la misma cuenta de Mercado Pago que estaba antes. Si querías usar otra, cierra sesión en Mercado Pago en este navegador (o usa una ventana privada) y vuelve a conectar.",
      }
    case "cancelled":
      return {
        tone: "error",
        message: "Cancelaste la conexión con Mercado Pago.",
      }
    case "state":
      return {
        tone: "error",
        message:
          "La solicitud de conexión expiró o no es válida. Inténtalo de nuevo.",
      }
    case "error_session":
      return {
        tone: "error",
        message:
          "Tu sesión cambió durante la conexión. Vuelve a intentarlo desde Configuración.",
      }
    case "error_exchange":
      return {
        tone: "error",
        message:
          "Mercado Pago rechazó la autorización. Revisa las credenciales de la aplicación.",
      }
    case "error_exchange_invalid_grant":
      return {
        tone: "error",
        message:
          "El código de autorización expiró o se usó dos veces. Vuelve a intentar la conexión.",
      }
    case "error_exchange_invalid_client":
      return {
        tone: "error",
        message:
          "El Client ID y el Client Secret no corresponden a la misma aplicación. Revisa las credenciales en Mercado Pago.",
      }
    case "error_exchange_invalid_scope":
      return {
        tone: "error",
        message:
          "La aplicación no tiene los permisos necesarios. Revisa los productos y permisos en Mercado Pago.",
      }
    case "error_account":
      return {
        tone: "error",
        message:
          "No se pudo leer la cuenta de Mercado Pago. Inténtalo de nuevo.",
      }
    case "error_unexpected":
      return {
        tone: "error",
        message: "No se pudo completar la conexión con Mercado Pago.",
      }
    default:
      return {
        tone: "error",
        message: "No se pudo conectar Mercado Pago. Inténtalo de nuevo.",
      }
  }
}

/** Parsea JSON solo si la respuesta trae cuerpo (un GET nulo llega vacío). */
async function readJson<T>(response: Response | null): Promise<T | null> {
  if (!response?.ok) return null

  const text = await response.text()
  if (!text.trim()) return null

  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const user = await requireUser()
  const params = await searchParams
  const notice = googleLinkNotice(first(params.google))
  const mp = first(params.mp)
  const mpNotice = mercadoPagoNotice(mp)
  const passwordRequired = first(params.password) === "required"
  const admin = isAdmin(user)

  const organizationResponse = await apiFetch("/organizations/current")
  const organization = organizationResponse.ok
    ? ((await organizationResponse.json()) as {
        slug: string
        brandColor: string | null
        theme: string
        logoUrl: string | null
        logoReceiptUrl: string | null
        address: string | null
        latitude: string | null
        longitude: string | null
        domain: string | null
        domainToken: string | null
        domainVerifiedAt: string | null
        customDomainEnabled: boolean
        slugChanges: number
        storage: StorageUsage | null
      })
    : null
  const practiceExpired =
    user.organizationPracticeMode &&
    user.organizationPracticeUntil !== null &&
    !user.organizationPracticeActive

  const branchesResponse = admin ? await apiFetch("/branches") : null
  const branches: Branch[] = branchesResponse?.ok
    ? ((await branchesResponse.json()) as Branch[])
    : []

  const subscriptionResponse = admin
    ? await apiFetch("/billing/subscription")
    : null
  const subscription = await readJson<Subscription>(subscriptionResponse)
  const maxBranches =
    subscription?.plan.maxBranches ?? MAX_ACTIVE_BRANCHES

  const posDevicesResponse = admin ? await apiFetch("/pos/devices") : null
  const posDevices: PosPairedDevice[] = posDevicesResponse?.ok
    ? ((await posDevicesResponse.json()) as PosPairedDevice[])
    : []

  const posDisplaysResponse = admin ? await apiFetch("/pos/displays") : null
  const posDisplays: PosDisplayInfo[] = posDisplaysResponse?.ok
    ? ((await posDisplaysResponse.json()) as PosDisplayInfo[])
    : []

  const mpStatusResponse = admin
    ? await apiFetch("/mercadopago/status")
    : null
  const mpStatus: MercadoPagoStatus | null = mpStatusResponse?.ok
    ? ((await mpStatusResponse.json()) as MercadoPagoStatus)
    : null

  const sessionsResponse = await apiFetch("/auth/sessions")
  const sessions: AuthSessionInfo[] = sessionsResponse.ok
    ? ((await sessionsResponse.json()) as AuthSessionInfo[])
    : []

  // Fase 0 de CFDI: solo lectura/escritura de datos fiscales, sin timbrado.
  const fiscalResponse = admin ? await apiFetch("/fiscal/profile") : null
  const fiscalProfile = await readJson<FiscalProfile>(fiscalResponse)

  const kitchenSettingsResponse = await apiFetch("/kitchen/settings")
  const kitchenSettings: KitchenSettings | null = kitchenSettingsResponse.ok
    ? ((await kitchenSettingsResponse.json()) as KitchenSettings)
    : null

  // Configuración avanzada de cocina (solo ADMIN).
  const kitchenConfigResponse = admin ? await apiFetch("/kitchen/config") : null
  const kitchenConfig = await readJson<KitchenConfig>(kitchenConfigResponse)

  const kitchenItemsResponse = admin
    ? await apiFetch("/catalog/items?includeInactive=false")
    : null
  const kitchenItems: Array<{ id: string; name: string }> =
    kitchenItemsResponse?.ok
      ? ((await kitchenItemsResponse.json()) as Array<{
          id: string
          name: string
        }>)
      : []

  const kitchenMenusResponse = admin ? await apiFetch("/catalog/menus") : null
  const kitchenMenus: Array<{ id: string; name: string }> =
    kitchenMenusResponse?.ok
      ? ((await kitchenMenusResponse.json()) as Array<{
          id: string
          name: string
        }>)
      : []

  // Inventario actual: sirve para marcar los insumos core que ya existen y
  // bloquear los que están en recetas.
  const [
    ingredientsResponse,
    categoriesResponse,
    locationsResponse,
    activeBranch,
    articleCategoriesResponse,
    recipeCategoriesResponse,
    optionPresetsResponse,
    diningTablesResponse,
    diningZonesResponse,
  ] = await Promise.all([
    apiFetch("/inventory/ingredients?includeInactive=true"),
    apiFetch("/inventory/ingredient-categories?includeInactive=true"),
    apiFetch("/inventory/ingredient-locations"),
    getActiveBranch(),
    apiFetch("/catalog/categories?includeInactive=true&kind=article"),
    apiFetch("/catalog/categories?includeInactive=true&kind=recipe"),
    apiFetch("/catalog/option-groups/presets"),
    admin ? apiFetch("/tables") : Promise.resolve(null),
    admin ? apiFetch("/tables/zones") : Promise.resolve(null),
  ])
  const ingredients: Ingredient[] = ingredientsResponse.ok
    ? ((await ingredientsResponse.json()) as Ingredient[])
    : []
  const categories: IngredientCategory[] = categoriesResponse.ok
    ? ((await categoriesResponse.json()) as IngredientCategory[])
    : []
  const locations: IngredientLocation[] = locationsResponse.ok
    ? ((await locationsResponse.json()) as IngredientLocation[])
    : []
  const articleCategories: Category[] = articleCategoriesResponse.ok
    ? ((await articleCategoriesResponse.json()) as Category[])
    : []
  const recipeCategories: Category[] = recipeCategoriesResponse.ok
    ? ((await recipeCategoriesResponse.json()) as Category[])
    : []
  const optionPresets: OptionGroupPreset[] = optionPresetsResponse.ok
    ? ((await optionPresetsResponse.json()) as OptionGroupPreset[])
    : []
  const diningTables: DiningTable[] =
    diningTablesResponse?.ok
      ? ((await diningTablesResponse.json()) as DiningTable[])
      : []
  const diningZones: DiningZone[] =
    diningZonesResponse?.ok
      ? ((await diningZonesResponse.json()) as DiningZone[])
      : []
  const inventoryLoaded = ingredientsResponse.ok
  const catalogLoaded =
    inventoryLoaded && categoriesResponse.ok && locationsResponse.ok
  const catalogCategoriesLoaded =
    articleCategoriesResponse.ok && recipeCategoriesResponse.ok

  return (
    <div className="@container/main flex flex-1 flex-col gap-6 px-4 py-6 lg:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Configuración
        </h1>
        <p className="text-sm text-muted-foreground">
          Tu cuenta, seguridad y preferencias del negocio.
        </p>
      </div>

      {notice ? <Notice {...notice} /> : null}
      {passwordRequired ? (
        <Notice
          tone="warning"
          message="Debes cambiar la contraseña inicial antes de usar el panel."
        />
      ) : null}
      {mpNotice ? <Notice {...mpNotice} /> : null}

      <SettingsTabs
        initialTab={
          passwordRequired ? "account" : mp ? "payments" : undefined
        }
        canManage={admin}
        account={
          <>
            <AccountCard
              name={user.name}
              username={user.username}
              email={user.email}
              emailVerified={user.emailVerified}
              googleLinked={user.googleLinked}
              roles={user.roles}
              organizationName={user.organizationName}
              twoFactorEnabled={user.twoFactorEnabled}
              twoFactorTotpEnabled={user.twoFactorTotpEnabled}
            />

            <PasswordCard />

            <SessionCard sessions={sessions} />

            <PosPinCard />
          </>
        }
        business={
          <>
            <BusinessCard
              name={user.organizationName ?? "Sin organización activa"}
              slug={organization?.slug ?? ""}
              slugChanges={organization?.slugChanges ?? 0}
              canManage={admin}
              customDomain={{
                domain: organization?.domain ?? null,
                domainToken: organization?.domainToken ?? null,
                domainVerifiedAt: organization?.domainVerifiedAt ?? null,
                enabled: organization?.customDomainEnabled ?? false,
                cnameTarget:
                  process.env.NEXT_PUBLIC_SAAS_ORIGIN ?? "saas.mishef.co",
              }}
              practice={{
                active: user.organizationPracticeActive,
                expired: practiceExpired,
                until: user.organizationPracticeUntil,
              }}
              logoUrl={organization?.logoUrl ?? null}
              currency={user.organizationCurrency}
            />

            <LocationCard
              address={organization?.address ?? null}
              latitude={organization?.latitude ?? null}
              longitude={organization?.longitude ?? null}
              canManage={admin}
            />

            <BranchesCard
              branches={branches}
              canManage={admin}
              maxBranches={maxBranches}
            />

            <PosDevicesCard
              devices={posDevices}
              branches={branches}
              canManage={admin}
            />

            <PosDisplaysCard
              displays={posDisplays}
              branches={branches}
              canManage={admin}
            />
          </>
        }
        salon={
          <SalonSettings
            branch={activeBranch}
            zones={diningZones}
            tables={diningTables}
            canManage={admin}
          />
        }
        payments={
          <>
            {admin && !mpStatus ? (
              <Card>
                <CardHeader>
                  <CardTitle>Mercado Pago Point</CardTitle>
                  <CardDescription>
                    Cobros en terminal desde el punto de venta.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    No se pudo leer el estado de la integración. Recarga la
                    página o revisa que la API esté disponible.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <MercadoPagoCard
                status={
                  mpStatus ?? {
                    configured: true,
                    connected: false,
                    connection: null,
                    terminals: [],
                  }
                }
                branches={branches}
                connectUrl={`${API_BASE_URL}/mercadopago/connect`}
                canManage={admin}
              />
            )}

            <FiscalCard profile={fiscalProfile} canManage={admin} />

            <Card>
              <CardHeader>
                <CardTitle>Cómo funciona</CardTitle>
                <CardDescription>
                  Lo que debes saber antes de cobrar en terminal.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
                  <li>
                    El dinero y la comisión de Mercado Pago van directo a la
                    cuenta del negocio; la app solo registra el cobro.
                  </li>
                  <li>
                    La terminal debe estar en modo punto de venta (PDV). La
                    Point Air 2 solo funciona en modo autoservicio.
                  </li>
                  <li>
                    El cobro se envía desde el POS y, cuando el cliente paga,
                    el pago se confirma solo y el saldo de la cuenta baja.
                  </li>
                  <li>
                    Si la terminal queda en “revisar terminal”, confirma el
                    cobro en el dispositivo y vuelve a sincronizar.
                  </li>
                </ul>
              </CardContent>
            </Card>
          </>
        }
        catalog={
          <>
            <CatalogCategoriesCard
              articleCategories={articleCategories}
              recipeCategories={recipeCategories}
              canManage={
                catalogCategoriesLoaded && canManageCatalog(user.roles)
              }
            />
            <CoreOptionGroupsCard
              presets={optionPresets}
              active={user.organizationUseCoreOptionGroups}
              canManage={canManageCatalog(user.roles)}
            />
          </>
        }
        kitchen={
          <>
            {kitchenConfig ? (
              <KitchenConfigCard
                config={kitchenConfig}
                items={kitchenItems}
                categories={articleCategories.map((category) => ({
                  id: category.id,
                  name: category.name,
                }))}
                menus={kitchenMenus}
                canManage={admin}
              />
            ) : null}

            {kitchenSettings ? (
              <KitchenPrepCard
                settings={kitchenSettings}
                canManage={admin}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                No se pudo cargar la configuración de cocina.
              </p>
            )}
          </>
        }
        inventory={
          <>
            <InventoryPreferencesCard
              categories={categories}
              useCoreSuggestions={user.organizationUseCoreSuggestions}
              canManage={catalogLoaded && canManageInventory(user.roles)}
              canManageSuggestions={admin}
            />

            {user.organizationUseCoreSuggestions ? (
              <CoreProductsCard
                ingredients={ingredients}
                categories={categories.filter((category) => category.isActive)}
                locations={locations}
                branchName={activeBranch?.name ?? null}
                storageKey={`np-core-presets:${user.organizationId ?? "default"}`}
                canManage={catalogLoaded && canManageInventory(user.roles)}
              />
            ) : null}
          </>
        }
        personalization={
          <>
            <ThemeCard
              theme={organization?.theme ?? "default"}
              canManage={admin}
            />

            <TaxSettingsCard
              taxRate={user.organizationTaxRate}
              canManage={admin}
            />

            <UnitsCard />
          </>
        }
      />
    </div>
  )
}
