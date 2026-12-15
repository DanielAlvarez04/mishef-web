"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { BellIcon, ClockIcon } from "lucide-react"

import { KioskDialog } from "@/components/attendance/kiosk-dialog"
import { FullscreenToggle } from "@/components/fullscreen-toggle"
import { KitchenSoundToggle } from "@/components/kitchen/kitchen-sound-toggle"
import { OfflineStatus } from "@/components/offline/offline-status"
import { ModeToggle } from "@/components/mode-toggle"
import { QuickSwitchMenu } from "@/components/pos/quick-switch-menu"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"

const pageTitles: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/pos": "Punto de venta",
  "/kitchen": "Cocina",
  "/menus": "Menús",
  "/catalog": "Catálogo",
  "/inventory": "Inventario",
  "/reports": "Reportes",
  "/attendance": "Asistencia",
  "/waste": "Merma",
  "/intel": "Intel",
  "/intel/notifications": "Bandeja",
  "/settings": "Configuración",
  "/platform": "Plataforma",
  "/plans": "Planes",
  "/subscriptions": "Suscripciones",
  "/users": "Usuarios",
  "/billing": "Facturación",
}

export function SiteHeader({
  branchName,
  showClock = false,
  intelUnread,
  quickSwitchEnabled = false,
  currentUserId,
}: {
  branchName?: string | null
  showClock?: boolean
  /** Si está definido, muestra la campana de la bandeja de Intel. */
  intelUnread?: number
  /** Habilita el cambio rápido de usuario en el header. */
  quickSwitchEnabled?: boolean
  currentUserId?: string
}) {
  const pathname = usePathname()
  const [kioskOpen, setKioskOpen] = React.useState(false)

  const nestedTitle = Object.keys(pageTitles)
    .sort((left, right) => right.length - left.length)
    .find((path) => pathname.startsWith(`${path}/`))

  const pageTitle = pageTitles[pathname] ?? pageTitles[nestedTitle ?? ""] ?? "Mishef"

  // El alcance de la vista siempre está a la vista: si hay sucursal activa el
  // título lo dice explícitamente ("Inventario de Centro").
  const title = branchName ? `${pageTitle} de ${branchName}` : pageTitle

  return (
    <>
      <header className="flex h-[calc(var(--header-height)+env(safe-area-inset-top))] shrink-0 items-center gap-2 border-b bg-card pt-[env(safe-area-inset-top)] transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-[calc(var(--header-height)+env(safe-area-inset-top))]">
        <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
          <SidebarTrigger className="-ml-1 hidden lg:inline-flex" />
          <Separator
            orientation="vertical"
            className="mx-2 hidden h-4 self-center! lg:block"
          />
          <h1 className="text-base font-medium">{title}</h1>
          <div className="ml-auto flex items-center gap-2">
            {quickSwitchEnabled && currentUserId ? (
              <QuickSwitchMenu
                enabled={quickSwitchEnabled}
                currentUserId={currentUserId}
              />
            ) : null}
            {pathname.startsWith("/kitchen") ? <KitchenSoundToggle /> : null}
            <ModeToggle />
            {typeof intelUnread === "number" ? (
              <Button
                variant="outline"
                size="icon"
                className="relative"
                title="Bandeja de Intel"
                nativeButton={false}
                render={<Link href="/intel?tab=bandeja" />}
              >
                <BellIcon className="size-4" />
                {intelUnread > 0 ? (
                  <span className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-primary-foreground">
                    {intelUnread > 9 ? "9+" : intelUnread}
                  </span>
                ) : null}
                <span className="sr-only">Bandeja de Intel</span>
              </Button>
            ) : null}
            {showClock ? (
              <Button
                type="button"
                variant="outline"
                size="icon"
                title="Checador"
                onClick={() => setKioskOpen(true)}
              >
                <ClockIcon className="size-4" />
                <span className="sr-only">Checador</span>
              </Button>
            ) : null}
            <FullscreenToggle />
            <OfflineStatus />
          </div>
        </div>
      </header>

      {showClock ? (
        <KioskDialog
          key={kioskOpen ? "open" : "closed"}
          open={kioskOpen}
          onOpenChange={setKioskOpen}
        />
      ) : null}
    </>
  )
}
