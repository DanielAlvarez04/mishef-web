"use client"

import * as React from "react"
import { DownloadIcon, SmartphoneIcon } from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  dismissInstallPrompt,
  readFalse,
  readInstallDismissed,
  readIos,
  readStandalone,
  subscribeToNothing,
  type BeforeInstallPromptEvent,
} from "@/lib/pwa"
import {
  hasFirstArticleTourParam,
  INSTALL_REQUEST_EVENT,
  isTourActive,
  TOUR_START_EVENT,
} from "@/lib/tour-events"

/**
 * Aviso de instalación de la PWA para quienes usan la app en una pestaña del
 * navegador.
 *
 * - Si Chromium ya emitió `beforeinstallprompt`, ofrece el botón nativo.
 * - En iOS (o sin prompt disponible) muestra los pasos manuales.
 * - No aparece si la app ya corre instalada y recuerda el descarte por
 *   versión en `localStorage`.
 * - Se coordina con el tour: no lo interrumpe y puede abrirse desde el
 *   checklist mediante `np:install-request`.
 */
export function InstallAppDialog() {
  const isStandalone = React.useSyncExternalStore(
    subscribeToNothing,
    readStandalone,
    readFalse
  )
  const isIos = React.useSyncExternalStore(subscribeToNothing, readIos, readFalse)
  const [promptEvent, setPromptEvent] =
    React.useState<BeforeInstallPromptEvent | null>(() =>
      typeof window === "undefined" ? null : (window.__pwaInstallPrompt ?? null)
    )
  const [installed, setInstalled] = React.useState(false)
  const [open, setOpen] = React.useState(false)
  /** Evita marcar el aviso como descartado cuando lo cierra un tour. */
  const closedByTourRef = React.useRef(false)
  /** El aviso ya se mostró en esta carga; no reabrirlo si el usuario lo cierra. */
  const openedRef = React.useRef(false)

  React.useEffect(() => {
    const handlePrompt = (event: Event) => {
      event.preventDefault()
      window.__pwaInstallPrompt = event as BeforeInstallPromptEvent
      setPromptEvent(event as BeforeInstallPromptEvent)
    }
    const handleInstalled = () => {
      setInstalled(true)
      setPromptEvent(null)
      setOpen(false)
    }

    window.addEventListener("beforeinstallprompt", handlePrompt)
    window.addEventListener("appinstalled", handleInstalled)

    return () => {
      window.removeEventListener("beforeinstallprompt", handlePrompt)
      window.removeEventListener("appinstalled", handleInstalled)
    }
  }, [])

  // Cualquier tour tiene prioridad: si el aviso ya estaba abierto, se cierra
  // sin marcarlo como descartado.
  React.useEffect(() => {
    const handleTourStart = () => {
      closedByTourRef.current = true
      setOpen(false)
      window.setTimeout(() => {
        closedByTourRef.current = false
      }, 0)
    }

    window.addEventListener(TOUR_START_EVENT, handleTourStart)

    return () => {
      window.removeEventListener(TOUR_START_EVENT, handleTourStart)
    }
  }, [])

  React.useEffect(() => {
    if (isStandalone || installed) return
    if (readInstallDismissed()) return

    // Un tour pendiente o en curso tiene prioridad sobre el aviso.
    if (isTourActive() || hasFirstArticleTourParam()) return

    let cancelled = false

    const timer = window.setTimeout(() => {
      if (cancelled || isTourActive() || openedRef.current) return
      openedRef.current = true
      setOpen(true)
    }, 3000)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [isStandalone, installed])

  // Apertura manual desde el checklist u otro punto de la app.
  React.useEffect(() => {
    const handleRequest = () => {
      if (isStandalone || installed || isTourActive()) return

      openedRef.current = true
      setPromptEvent(window.__pwaInstallPrompt ?? null)
      setOpen(true)
    }

    window.addEventListener(INSTALL_REQUEST_EVENT, handleRequest)

    return () => {
      window.removeEventListener(INSTALL_REQUEST_EVENT, handleRequest)
    }
  }, [isStandalone, installed])

  // Mientras el diálogo está abierto, el checklist se oculta por CSS.
  React.useEffect(() => {
    if (!open) return

    document.body.dataset.installDialog = "true"

    return () => {
      delete document.body.dataset.installDialog
    }
  }, [open])

  async function handleInstall() {
    if (!promptEvent) return

    try {
      await promptEvent.prompt()
      const choice = await promptEvent.userChoice

      if (choice.outcome === "accepted") {
        setInstalled(true)
      }
    } catch {
      // El navegador puede rechazar el prompt (permisos o iOS).
    } finally {
      setPromptEvent(null)
      window.__pwaInstallPrompt = undefined
      setOpen(false)
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next, details) => {
        setOpen(next)

        if (next) return

        const closedByUser =
          details.reason !== "imperative-action" && details.reason !== "none"

        if (closedByUser && !closedByTourRef.current) {
          dismissInstallPrompt()
        }

        closedByTourRef.current = false
      }}
    >
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-primary/10 text-primary">
            <SmartphoneIcon />
          </AlertDialogMedia>
          <AlertDialogTitle>Instala Mishef en este dispositivo</AlertDialogTitle>
          <AlertDialogDescription>
            {promptEvent ? (
              "Ábrela como una app, sin la barra del navegador. Además conserva las comandas pendientes si se corta la conexión."
            ) : isIos ? (
              <>
                En iPhone o iPad: toca <strong>Compartir</strong> y luego{" "}
                <strong>Agregar a pantalla de inicio</strong>.
              </>
            ) : (
              <>
                Abre el menú del navegador y elige{" "}
                <strong>Instalar aplicación</strong> (o{" "}
                <strong>Agregar a la pantalla de inicio</strong>).
              </>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          {promptEvent ? (
            <>
              <AlertDialogCancel>Ahora no</AlertDialogCancel>
              <AlertDialogAction onClick={() => void handleInstall()}>
                <DownloadIcon />
                Instalar aplicación
              </AlertDialogAction>
            </>
          ) : (
            <AlertDialogAction>Entendido</AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
