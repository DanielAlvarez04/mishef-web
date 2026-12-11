"use client"

import { usePathname } from "next/navigation"

import { usePwaUpdate } from "@/hooks/use-pwa-update"

import { UpdateBanner } from "./update-banner"

/**
 * Raíces donde no se muestra el aviso: pantallas de cliente y kiosco, que
 * pueden quedar abiertas durante días sin que nadie lo cierre.
 */
const HIDDEN_ROOTS = new Set(["display", "m", "menu", "mi"])

function isHiddenPath(pathname: string): boolean {
  const [root] = pathname.split("/").filter(Boolean)

  return root !== undefined && HIDDEN_ROOTS.has(root)
}

/**
 * Único punto de registro del service worker y del aviso de actualización.
 * Se monta en el layout raíz; el hook y `ensureServiceWorker()` se encargan de
 * que no haya registros duplicados.
 */
export function PwaUpdateProvider() {
  const pathname = usePathname() ?? "/"
  const { needRefresh, update, dismiss } = usePwaUpdate()

  if (!needRefresh || isHiddenPath(pathname)) return null

  return <UpdateBanner onUpdate={update} onDismiss={dismiss} />
}
