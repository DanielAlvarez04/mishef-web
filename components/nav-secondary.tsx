"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

export function NavSecondary({
  items,
  onNavigate,
  ...props
}: {
  items: {
    title: string
    url: string
    icon: React.ReactNode
  }[]
  /** Cierra el Sheet móvil al elegir una página. */
  onNavigate?: () => void
} & React.ComponentPropsWithoutRef<typeof SidebarGroup>) {
  const pathname = usePathname()

  return (
    <SidebarGroup {...props}>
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
