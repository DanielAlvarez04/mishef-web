"use client"

import * as React from "react"

import {
  applyUpdate,
  dismissUpdate,
  getUpdateSnapshot,
  registerSW,
  subscribeToUpdate,
  type PwaUpdateController,
} from "@/lib/pwa-sw"

const readServerSnapshot = () => false

/**
 * Expone el aviso de actualización de la PWA.
 *
 * Debe montarse una sola vez (lo hace `PwaUpdateProvider` en el layout raíz):
 * el registro del service worker es único y compartido por toda la app.
 */
export function usePwaUpdate(): PwaUpdateController {
  const needRefresh = React.useSyncExternalStore(
    subscribeToUpdate,
    getUpdateSnapshot,
    readServerSnapshot
  )

  React.useEffect(() => {
    registerSW()
  }, [])

  return React.useMemo(
    () => ({
      needRefresh,
      update: applyUpdate,
      dismiss: dismissUpdate,
    }),
    [needRefresh]
  )
}
