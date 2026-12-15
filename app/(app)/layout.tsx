import { redirect } from "next/navigation"
import { cookies, headers } from "next/headers"

import { AppSidebar } from "@/components/app-sidebar"
import { BillingBanner } from "@/components/billing/billing-banner"
import { FeatureRouteGate } from "@/components/feature-route-gate"
import { FeaturesProvider } from "@/components/features-provider"
import { ImpersonationBanner } from "@/components/impersonation-banner"
import { MobileTabBar } from "@/components/mobile-tab-bar"
import { OrderReadyNotifications } from "@/components/notifications/order-ready-notifications"
import { OfflineProvider } from "@/components/offline/offline-provider"
import { InstallAppDialog } from "@/components/offline/install-app-dialog"
import { SiteHeader } from "@/components/site-header"
import { ArticlePresentationsTour } from "@/components/tour/article-presentations-tour"
import { FirstArticleTour } from "@/components/tour/first-article-tour"
import { PosTour } from "@/components/tour/pos-tour"
import { SetupChecklist } from "@/components/tour/setup-checklist"
import { UserCreateTour } from "@/components/tour/user-create-tour"
import { Button } from "@/components/ui/button"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { apiFetch } from "@/lib/api"
import { tenantBaseUrl } from "@/lib/app-origin"
import {
  resendVerificationForm,
  snoozeVerificationForm,
} from "@/app/(app)/settings/security-actions"
import type { Branch } from "@/lib/branches"
import { getActiveBranch, getBranches } from "@/lib/branch-server"
import { CurrencyProvider } from "@/lib/currency"
import { brandStyle } from "@/lib/brand"
import { DEFAULT_FEATURES, isFeatureEnabled } from "@/lib/features"
import { getEffectiveFeatures } from "@/lib/features-server"
import { displayName, isAdmin, requireUser } from "@/lib/session"
import { getTenant } from "@/lib/tenant"
import { VERIFY_SNOOZE_COOKIE } from "@/lib/verify-email"

/**
 * Rutas del panel de plataforma. Un superadmin no ve el panel del negocio:
 * cualquier otra ruta lo devuelve a `/platform`.
 */
const PLATFORM_PATHS = [
  "/platform",
  "/plans",
  "/subscriptions",
  "/users",
]

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await requireUser()

  // Las altas nuevas (registro público o Google) configuran su negocio y
  // usuario antes de entrar. Las cuentas internas de empleados no pasan por el
  // onboarding: las crea un ADMIN y el paso del negocio requiere ADMIN. En una
  // sesión de soporte no se fuerza el onboarding del usuario objetivo.
  if (!user.onboarded && isAdmin(user) && !user.impersonation) {
    redirect("/onboarding")
  }

  // El proxy inyecta `x-pathname`; sin esa cabecera se deja pasar para no
  // provocar un bucle de redirecciones.
  const requestHeaders = await headers()
  const pathname = (requestHeaders.get("x-pathname") ?? "").split("?")[0]
  const host = (
    requestHeaders.get("x-forwarded-host") ??
    requestHeaders.get("host") ??
    ""
  )
    .split(":")[0]
    .trim()
    .toLowerCase()
  const tenantSlug = requestHeaders.get("x-tenant")?.trim().toLowerCase() ?? null
  const tenantDomain =
    requestHeaders.get("x-tenant-domain")?.trim().toLowerCase() ?? null
  const isLocalHost =
    host === "localhost" ||
    host === "127.0.0.1" ||
    host.endsWith(".local") ||
    /^\d+\.\d+\.\d+\.\d+$/.test(host)
  const configuredBase = (
    process.env.NEXT_PUBLIC_TENANT_DOMAIN ?? "mishef.co"
  )
    .trim()
    .toLowerCase()
  const baseDomain = host.startsWith("app.")
    ? host.slice(4)
    : host.startsWith("www.")
      ? host.slice(4)
      : configuredBase
  // En local el subdominio del negocio usa http y el puerto del panel; en
  // producción, https sin puerto. Se calcula con el mismo helper que usan los
  // enlaces al dashboard para no romper la redirección en desarrollo.
  const tenantHome = user.organizationSlug
    ? await tenantBaseUrl(user.organizationSlug)
    : ""

  // Solo el dominio principal permite al dueño; el resto de usuarios debe
  // entrar por su subdominio. Además, una sesión de otro negocio nunca se
  // reutiliza en el host equivocado.
  if (!user.isPlatformAdmin && !isLocalHost && tenantHome) {
    if (tenantSlug || tenantDomain) {
      const tenant = await getTenant()

      if (tenant?.slug && tenant.slug !== user.organizationSlug) {
        redirect(`${tenantHome}${pathname || "/dashboard"}`)
      }
    } else if (host === `app.${baseDomain}` || host === baseDomain) {
      redirect(`${tenantHome}${pathname || "/dashboard"}`)
    }
  }

  const platformArea = PLATFORM_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  )
  const platformMode = user.isPlatformAdmin

  if (platformMode && pathname && !platformArea) {
    redirect("/platform")
  }

  // El superadmin opera sobre `mishef-platform`: no necesita sucursales y la
  // consulta solo añadiría latencia.
  if (user.mustChangePassword && pathname && pathname !== "/settings") {
    redirect("/settings?password=required")
  }

  const [branches, activeBranch] = platformMode
    ? ([[] as Branch[], null] as [Branch[], Branch | null])
    : await Promise.all([getBranches(), getActiveBranch()])

  // Funciones activas de la organización. El helper usa `cache`, así que las
  // páginas que también las necesitan no repiten la llamada.
  const features = platformMode
    ? DEFAULT_FEATURES
    : await getEffectiveFeatures()

  const canUseIntel =
    !platformMode &&
    isFeatureEnabled(features, "intel.notifications") &&
    (isAdmin(user) || user.roles.includes("INVENTORY_MANAGER"))

  // Quien levanta pedidos recibe el aviso de «listo» desde cualquier página.
  const canReceiveOrderReady =
    !platformMode &&
    isFeatureEnabled(features, "pos") &&
    user.roles.some((role) =>
      ["ADMIN", "WAITER", "CASHIER"].includes(role)
    )
  let intelUnread: number | undefined

  if (canUseIntel) {
    try {
      const response = await apiFetch("/intel/notifications/unread-count")
      intelUnread = response.ok
        ? ((await response.json()) as { count: number }).count
        : 0
    } catch {
      intelUnread = 0
    }
  }

  // El `SidebarProvider` guarda el estado en la cookie `sidebar_state`: se lee
  // aquí para que el sidebar arranque colapsado si el usuario lo dejó así.
  const cookieStore = await cookies()
  const sidebarOpen = cookieStore.get("sidebar_state")?.value !== "false"
  const verifyReminderSnoozed =
    cookieStore.get(VERIFY_SNOOZE_COOKIE)?.value === user.id

  // Cambio rápido de usuario: disponible en cualquier dispositivo y cuenta
  // con sesión normal. Las sesiones de soporte y de plataforma quedan fuera.
  const quickSwitchEnabled =
    !platformMode && !user.isPlatformAdmin && !user.impersonation

  return (
    <CurrencyProvider currency={user.organizationCurrency}>
      <OfflineProvider userId={user.id}>
        <FeaturesProvider features={features}>
          <OrderReadyNotifications
            userId={user.id}
            enabled={canReceiveOrderReady}
          />
          <SidebarProvider
          defaultOpen={sidebarOpen}
          data-theme={user.organizationTheme}
          style={
            {
              ...brandStyle(user.organizationBrandColor),
              "--sidebar-width": "calc(var(--spacing) * 72)",
              "--header-height": "calc(var(--spacing) * 12)",
            } as React.CSSProperties
          }
        >
          <AppSidebar
            variant="inset"
            organizationName={user.organizationName}
            organizationLogoUrl={user.organizationLogoUrl}
            isAdmin={isAdmin(user)}
            isPlatformAdmin={user.isPlatformAdmin}
            roles={user.roles}
            features={features}
            showNotifications={canReceiveOrderReady}
            branches={branches}
            activeBranchId={activeBranch?.id ?? user.branchId ?? null}
            lockedBranch={Boolean(user.branchId)}
            user={{
              name: displayName(user),
              email: user.email,
              username: user.username,
              role: user.roles[0],
            }}
          />
          <SidebarInset className="no-scrollbar h-svh scroll-pb-[calc(4.5rem+env(safe-area-inset-bottom))] overflow-y-auto max-lg:landscape:scroll-pb-0 max-lg:landscape:pl-[calc(4rem_+_env(safe-area-inset-left))] lg:scroll-pb-0">
            <SiteHeader
              branchName={
                branches.length > 1 ? (activeBranch?.name ?? null) : null
              }
              showClock={!platformMode && isFeatureEnabled(features, "attendance")}
              intelUnread={intelUnread}
              quickSwitchEnabled={quickSwitchEnabled}
              currentUserId={user.id}
            />
            {!user.isPlatformAdmin &&
            user.email &&
            !user.emailVerified &&
            !verifyReminderSnoozed ? (
              <div className="border-b bg-amber-500/10 px-4 py-2 text-sm lg:px-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-amber-800 dark:text-amber-300">
                    Verifica tu correo <strong>{user.email}</strong> para
                    desbloquear facturación, dominio propio y 2FA.
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <form action={resendVerificationForm}>
                      <Button type="submit" size="sm" variant="outline">
                        Reenviar verificación
                      </Button>
                    </form>
                    <form action={snoozeVerificationForm}>
                      <Button
                        type="submit"
                        size="sm"
                        variant="ghost"
                        className="text-amber-800 hover:bg-amber-500/15 dark:text-amber-300"
                      >
                        Recuérdame en 3 días
                      </Button>
                    </form>
                  </div>
                </div>
              </div>
            ) : null}
            {user.impersonation ? (
              <ImpersonationBanner
                userName={displayName(user)}
                organizationName={user.organizationName}
                byName={user.impersonation.byName}
              />
            ) : null}
            <BillingBanner enabled={isAdmin(user) && !user.isPlatformAdmin} />
            {/* Sin `min-h-0`: el contenido alto debe arrastrar el padding
                inferior para que la barra móvil no tape el final de la página. */}
            <div className="flex flex-1 flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))] max-lg:landscape:pb-0 lg:pb-0">
              <FeatureRouteGate>{children}</FeatureRouteGate>
            </div>
          </SidebarInset>
          <MobileTabBar
            isPlatformAdmin={user.isPlatformAdmin}
            roles={user.roles}
            features={features}
          />
          <FirstArticleTour
            enabled={
              isAdmin(user) &&
              !user.isPlatformAdmin &&
              !user.impersonation &&
              !user.mustChangePassword &&
              features.catalog !== false
            }
            pricesIncludeTax={user.organizationPricesIncludeTax}
          />
          <ArticlePresentationsTour
            enabled={
              isAdmin(user) &&
              !user.isPlatformAdmin &&
              !user.impersonation &&
              !user.mustChangePassword &&
              features.catalog !== false
            }
          />
          <PosTour
            enabled={
              isAdmin(user) &&
              !user.isPlatformAdmin &&
              !user.impersonation &&
              !user.mustChangePassword &&
              features.pos !== false
            }
            practiceActive={user.organizationPracticeActive}
          />
          <UserCreateTour
            enabled={
              isAdmin(user) &&
              !user.isPlatformAdmin &&
              !user.impersonation &&
              !user.mustChangePassword &&
              features.users !== false
            }
          />
          <SetupChecklist
            enabled={
              isAdmin(user) &&
              !user.isPlatformAdmin &&
              !user.impersonation &&
              !user.mustChangePassword &&
              features.catalog !== false
            }
            userId={user.id}
            posEnabled={features.pos !== false}
            userEnabled={features.users !== false}
          />
          <InstallAppDialog />
        </SidebarProvider>
        </FeaturesProvider>
      </OfflineProvider>
    </CurrencyProvider>
  )
}
