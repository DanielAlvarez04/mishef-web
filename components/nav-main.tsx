"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

export function NavMain({
  items,
  label,
  onNavigate,
}: {
  items: {
    title: string
    url: string
    icon?: React.ReactNode
  }[]
  /** Título del grupo en el sidebar (p. ej. "Aplicación"). */
  label?: string
  /** Cierra el Sheet móvil al elegir una página. */
  onNavigate?: () => void
}) {
  const pathname = usePathname()

  return (
    <SidebarGroup>
      {label ? <SidebarGroupLabel>{label}</SidebarGroupLabel> : null}
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton
                tooltip={item.title}
                data-nav-url={item.url}
                isActive={
                  pathname === item.url || pathname.startsWith(`${item.url}/`)
                }
                render={
                  <Link
                    href={item.url}
                    data-nav-url={item.url}
                    onClick={onNavigate}
                  />
                }
              >
                {item.icon}
                <span>{item.title}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
