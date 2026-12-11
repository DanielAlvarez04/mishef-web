"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useSyncExternalStore } from "react"
import { toast } from "sonner"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import {
  BellIcon,
  EllipsisVerticalIcon,
  LogOutIcon,
  ReceiptTextIcon,
  Settings2Icon,
} from "lucide-react"

import { logout } from "@/app/(app)/logout-action"
import {
  notificationPermission,
  unlockNotificationAudio,
} from "@/lib/notifications"
import { clearOfflineShells } from "@/lib/offline/clear"
import {
  enableOrderNotifications,
  pushSupportHint,
  syncPushSubscription,
  testPushNotification,
  unsubscribeFromPush,
} from "@/lib/push"
import { roleLabel } from "@/lib/roles"

export interface NavUserData {
  name: string
  email?: string | null
  username?: string | null
  avatar?: string | null
  role?: string
}

function initials(name: string, fallback: string) {
  const source = name.trim() || fallback
  const parts = source.split(/[\s@._-]+/).filter(Boolean)

  return (parts[0]?.[0] ?? "?").concat(parts[1]?.[0] ?? "").toUpperCase()
}

export function NavUser({
  user,
  showBilling = false,
  showSettings = false,
  showNotifications = false,
}: {
  user: NavUserData
  /** Solo el ADMIN del negocio puede abrir Facturación. */
  showBilling?: boolean
  /** El superadmin de plataforma no entra a Configuración. */
  showSettings?: boolean
  /** Quien levanta pedidos puede activar avisos de «listo». */
  showNotifications?: boolean
}) {
  const { isMobile } = useSidebar()
  const router = useRouter()
  const [loggingOut, setLoggingOut] = useState(false)

  async function handleLogout() {
    setLoggingOut(true)

    try {
      // El dispositivo puede ser compartido: no debe seguir recibiendo los
      // pedidos del usuario que acaba de salir.
      await unsubscribeFromPush()

      const result = await logout()

      // Las copias offline del POS y la cocina son HTML autenticado: no deben
      // sobrevivir al cierre de sesión en un dispositivo compartido.
      void clearOfflineShells()

      if (result.ok && result.data?.redirectTo) {
        window.location.assign(result.data.redirectTo)
        return
      }

      router.replace("/login")
      router.refresh()
    } finally {
      setLoggingOut(false)
    }
  }

  const accountLine = user.email ?? (user.username ? `@${user.username}` : "")
  const fallback = initials(user.name, accountLine || "Usuario")
  const subtitle = roleLabel(user.role) ?? accountLine

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton size="lg" className="aria-expanded:bg-muted" />
            }
          >
            <Avatar className="size-8 rounded-lg">
              {user.avatar ? (
                <AvatarImage src={user.avatar} alt={user.name} />
              ) : null}
              <AvatarFallback className="rounded-lg">{fallback}</AvatarFallback>
            </Avatar>
            <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
              <span className="truncate font-medium">{user.name}</span>
              <span className="truncate text-xs text-foreground/70">
                {subtitle}
              </span>
            </div>
            <EllipsisVerticalIcon className="ml-auto size-4 group-data-[collapsible=icon]:hidden" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="min-w-56"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="p-0 font-normal">
                <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                  <Avatar className="size-8">
                    {user.avatar ? (
                      <AvatarImage src={user.avatar} alt={user.name} />
                    ) : null}
                    <AvatarFallback className="rounded-lg">
                      {fallback}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{user.name}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {accountLine}
                    </span>
                  </div>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            {showBilling || showSettings || showNotifications ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  {showBilling ? (
                    <DropdownMenuItem render={<Link href="/billing" />}>
                      <ReceiptTextIcon />
                      Facturación
                    </DropdownMenuItem>
                  ) : null}
                  {showSettings ? (
                    <DropdownMenuItem render={<Link href="/settings" />}>
                      <Settings2Icon />
                      Configuración
                    </DropdownMenuItem>
                  ) : null}
                  {showNotifications ? <NotificationPermissionItem /> : null}
                </DropdownMenuGroup>
              </>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              disabled={loggingOut}
              onClick={handleLogout}
            >
              <LogOutIcon />
              {loggingOut ? "Cerrando sesión..." : "Cerrar sesión"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

/**
 * Activa las notificaciones del navegador para avisos de pedidos listos.
 *
 * El permiso se pide desde un clic (gesto válido) y también desbloquea el audio
 * de la campanilla. Si el navegador no soporta notificaciones, no se muestra.
 */
function subscribeNotificationPermission(onChange: () => void) {
  window.addEventListener("focus", onChange)
  window.addEventListener("np:notification-permission", onChange)

  return () => {
    window.removeEventListener("focus", onChange)
    window.removeEventListener("np:notification-permission", onChange)
  }
}

function getNotificationPermission() {
  return notificationPermission()
}

function getServerNotificationPermission() {
  return "unsupported" as const
}

function NotificationPermissionItem() {
  const permission = useSyncExternalStore(
    subscribeNotificationPermission,
    getNotificationPermission,
    getServerNotificationPermission
  )

  if (permission === "unsupported") return null

  if (permission === "denied") {
    return (
      <DropdownMenuItem disabled>
        <BellIcon />
        Notificaciones bloqueadas
      </DropdownMenuItem>
    )
  }

  if (permission === "granted") {
    return (
      <>
        <DropdownMenuItem disabled>
          <BellIcon />
          Notificaciones activas
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={async () => {
            const ready = await syncPushSubscription(true)

            if (!ready) {
              toast.error(await pushSupportHint())
              return
            }

            const sent = await testPushNotification()

            if (sent) toast.success("Notificación de prueba enviada")
            else toast.error(await pushSupportHint())
          }}
        >
          <BellIcon />
          Probar notificación
        </DropdownMenuItem>
      </>
    )
  }

  return (
    <DropdownMenuItem
      onClick={async () => {
        unlockNotificationAudio()
        const enabled = await enableOrderNotifications()
        window.dispatchEvent(new Event("np:notification-permission"))

        if (enabled) toast.success("Notificaciones activadas")
        else toast.error(await pushSupportHint())
      }}
    >
      <BellIcon />
      Activar notificaciones
    </DropdownMenuItem>
  )
}
