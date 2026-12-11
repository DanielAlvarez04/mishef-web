"use client"

import * as React from "react"
import Link from "next/link"

import { BranchSelect } from "@/components/branch-select"
import { MishefLogo } from "@/components/brand/mishef-logo"
import { NavMain } from "@/components/nav-main"
import { NavUser, type NavUserData } from "@/components/nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar"
import type { Branch } from "@/lib/branches"
import {
  APPLICATION_NAV,
  PLATFORM_NAV,
  SERVICE_NAV,
  canSeeNavItem,
  sortServiceNav,
  type NavItem,
} from "@/lib/navigation"

/** Convierte la definición compartida en items con el icono ya renderizado. */
function withIcons(items: NavItem[]) {
  return items.map((item) => {
    const Icon = item.icon

    return { ...item, icon: <Icon /> }
  })
}

const navPlatform = withIcons(PLATFORM_NAV)

export function AppSidebar({
  user,
  organizationName,
  organizationLogoUrl = null,
  isAdmin = false,
  isPlatformAdmin = false,
  roles = [],
  features = {},
  showNotifications = false,
  branches = [],
  activeBranchId = null,
  lockedBranch = false,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  user: NavUserData
  organizationName?: string | null
  /** Logo propio del negocio; si no existe se usa la marca Mishef. */
  organizationLogoUrl?: string | null
  isAdmin?: boolean
  isPlatformAdmin?: boolean
  roles?: string[]
  /** Funciones activas de la organización. El superadmin no las usa. */
  features?: Record<string, boolean>
  /** Muestra la opción para activar avisos de pedidos listos. */
  showNotifications?: boolean
  branches?: Branch[]
  activeBranchId?: string | null
  lockedBranch?: boolean
}) {
  const { setOpenMobile } = useSidebar()

  const serviceItems = React.useMemo(
    () =>
      withIcons(
        sortServiceNav(
          SERVICE_NAV.filter((item) => canSeeNavItem(item, roles, features))
        )
      ),
    [roles, features]
  )
  const applicationItems = React.useMemo(
    () =>
      withIcons(
        APPLICATION_NAV.filter((item) =>
          canSeeNavItem(item, roles, features)
        )
      ),
    [roles, features]
  )

  // En móvil el sidebar es un Sheet: al elegir una página debe cerrarse para
  // no seguir tapando el contenido. Se hace en el click, no en un efecto,
  // para no provocar renders en cascada.
  const closeMobileSidebar = React.useCallback(() => {
    setOpenMobile(false)
  }, [setOpenMobile])

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              className="data-[slot=sidebar-menu-button]:p-1.5!"
              tooltip={
                isPlatformAdmin
                  ? "Mishef Plataforma"
                  : (organizationName ?? "Mishef")
              }
              render={<Link href={isPlatformAdmin ? "/platform" : "/dashboard"} onClick={closeMobileSidebar} />}
            >
              {organizationLogoUrl && !isPlatformAdmin ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={organizationLogoUrl}
                  alt=""
                  className="size-5! shrink-0 rounded-md object-cover"
                />
              ) : (
                <MishefLogo variant="mark" className="size-5!" />
              )}
              <span className="truncate text-base font-semibold">
                {isPlatformAdmin
                  ? "Mishef Plataforma"
                  : (organizationName ?? "Mishef")}
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="gap-0">
        {isPlatformAdmin ? (
          <NavMain
            items={navPlatform}
            label="Plataforma"
            onNavigate={closeMobileSidebar}
          />
        ) : (
          <>
            {branches.length > 1 ? (
              <>
                <SidebarGroup>
                  <SidebarGroupLabel>Sucursales</SidebarGroupLabel>
                  <SidebarGroupContent>
                    <BranchSelect
                      branches={branches}
                      activeBranchId={activeBranchId}
                      locked={lockedBranch}
                    />
                  </SidebarGroupContent>
                </SidebarGroup>
                <SidebarSeparator />
              </>
            ) : null}
            {serviceItems.length > 0 ? (
              <NavMain
                items={serviceItems}
                label="Servicio"
                onNavigate={closeMobileSidebar}
              />
            ) : null}
            {serviceItems.length > 0 && applicationItems.length > 0 ? (
              <SidebarSeparator />
            ) : null}
            {applicationItems.length > 0 ? (
              <NavMain
                items={applicationItems}
                label="Aplicación"
                onNavigate={closeMobileSidebar}
              />
            ) : null}
          </>
        )}
      </SidebarContent>
      <SidebarFooter>
        <NavUser
          user={user}
          showBilling={isAdmin && !isPlatformAdmin}
          showSettings={!isPlatformAdmin && features.settings !== false}
          showNotifications={showNotifications}
        />
      </SidebarFooter>
    </Sidebar>
  )
}
