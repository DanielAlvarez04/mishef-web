"use client"

import { useRouter } from "next/navigation"
import { LogOutIcon } from "lucide-react"

import { Button } from "@/components/ui/button"

export function CustomerLogoutButton() {
  const router = useRouter()

  async function logout() {
    await fetch("/api/customer-auth/logout", { method: "POST" })
    router.push("/mi/login")
    router.refresh()
  }

  return (
    <Button variant="outline" size="sm" onClick={logout}>
      <LogOutIcon />
      Cerrar sesión
    </Button>
  )
}
