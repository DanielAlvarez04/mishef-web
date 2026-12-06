"use client"

import { useCallback, useEffect, useRef } from "react"
import { usePathname, useRouter } from "next/navigation"
import { toast } from "sonner"
import type { Checklist, ChecklistItem } from "driver.js/checklist"

import "driver.js/dist/driver.css"
import "driver.js/dist/checklist.css"
import "./setup-checklist.css"

import { getChecklistStatus } from "@/app/(app)/checklist-actions"
import {
  markChecklistDone,
  ONBOARDING_CHECKLIST_ITEMS,
  readChecklistDone,
  writeChecklistDone,
  type OnboardingChecklistStatus,
} from "@/lib/onboarding-checklist"
import { readIos, readStandalone } from "@/lib/pwa"
import {
  INSTALL_REQUEST_EVENT,
  POS_CHECKOUT_VIEWED_EVENT,
  START_FIRST_ARTICLE_TOUR_EVENT,
  TOUR_END_EVENT,
  TOUR_START_EVENT,
} from "@/lib/tour-events"

/** Cuentas más nuevas que esto muestran siempre el checklist. */
const NEW_ACCOUNT_WINDOW_MS = 60 * 24 * 60 * 60 * 1000
const REFRESH_THROTTLE_MS = 1500

function isOperationalRoute(pathname: string): boolean {
  return (
    pathname === "/pos" ||
    pathname.startsWith("/pos/") ||
    pathname === "/kitchen" ||
    pathname.startsWith("/kitchen/")
  )
}

/**
 * Checklist «Primeros pasos».
 *
 * Usa `driver.js/checklist` y vive en el layout de la app. Los pasos de
 * artículo/equipo se sincronizan con la API; ver el cobro sin confirmar y
 * instalar la PWA se detectan en el navegador y se guardan por usuario.
 */
export function SetupChecklist({
  enabled,
  userId,
  posEnabled = true,
  teamEnabled = true,
}: {
  enabled: boolean
  userId: string
  posEnabled?: boolean
  teamEnabled?: boolean
}) {
  const pathname = usePathname()
  const router = useRouter()
  const checklistRef = useRef<Checklist | null>(null)
  const statusRef = useRef<OnboardingChecklistStatus | null>(null)
  const installedRef = useRef(false)
  const completedRef = useRef(false)
  const startedFromChecklistRef = useRef(false)
  const lastRefreshRef = useRef(0)

  const applyBrandColor = useCallback(() => {
    const provider = document.querySelector<HTMLElement>(
      '[data-slot="sidebar-wrapper"]'
    )
    const root = document.querySelector<HTMLElement>(".np-checklist")

    if (!provider || !root) return

    const styles = window.getComputedStyle(provider)
    const primary = styles.getPropertyValue("--primary").trim()
    const primaryForeground = styles
      .getPropertyValue("--primary-foreground")
      .trim()

    if (primary) {
      root.style.setProperty("--primary", primary)
      root.style.setProperty("--driver-checklist-color", primary)
    }

    if (primaryForeground) {
      root.style.setProperty("--primary-foreground", primaryForeground)
    }
  }, [])

  const refreshStatus = useCallback(
    async (force = false) => {
      if (!enabled) return

      const now = Date.now()

      if (!force && now - lastRefreshRef.current < REFRESH_THROTTLE_MS) {
        return
      }

      lastRefreshRef.current = now

      try {
        const result = await getChecklistStatus()

        if (!result.ok || !result.data) return

        statusRef.current = result.data
        checklistRef.current?.refresh()
      } catch {
        // Sin API se conserva el último estado conocido.
      }
    },
    [enabled]
  )

  // Si el layout se reutiliza para otra sesión, no arrastrar el progreso previo.
  useEffect(() => {
    completedRef.current = false
    statusRef.current = null
    installedRef.current = false
    startedFromChecklistRef.current = false
    lastRefreshRef.current = 0
  }, [userId])

  // Ver los métodos de pago del POS completa el paso sin crear ningún cobro.
  useEffect(() => {
    if (!enabled) return

    const handleCheckoutViewed = () => {
      markChecklistDone(userId, ONBOARDING_CHECKLIST_ITEMS.posCheckout)
      checklistRef.current?.complete(ONBOARDING_CHECKLIST_ITEMS.posCheckout)
    }

    const handleInstalled = () => {
      installedRef.current = true
      markChecklistDone(userId, ONBOARDING_CHECKLIST_ITEMS.installApp)
      checklistRef.current?.complete(ONBOARDING_CHECKLIST_ITEMS.installApp)
    }

    window.addEventListener(POS_CHECKOUT_VIEWED_EVENT, handleCheckoutViewed)
    window.addEventListener("appinstalled", handleInstalled)

    return () => {
      window.removeEventListener(POS_CHECKOUT_VIEWED_EVENT, handleCheckoutViewed)
      window.removeEventListener("appinstalled", handleInstalled)
    }
  }, [enabled, userId])

  // El tour manda: mientras corre, el panel se cierra. Al terminar se refresca
  // el estado y, si se lanzó desde el checklist, se vuelve a abrir.
  useEffect(() => {
    if (!enabled) return

    const handleTourStart = () => {
      checklistRef.current?.close()
    }

    const handleTourEnd = () => {
      const openAfter = startedFromChecklistRef.current
      startedFromChecklistRef.current = false

      void refreshStatus(true).then(() => {
        const current = checklistRef.current

        if (!current || completedRef.current) return
        if (isOperationalRoute(window.location.pathname)) return

        if (!current.isVisible()) {
          current.show()
          applyBrandColor()
        }

        if (openAfter) current.open()
      })
    }

    window.addEventListener(TOUR_START_EVENT, handleTourStart)
    window.addEventListener(TOUR_END_EVENT, handleTourEnd)

    return () => {
      window.removeEventListener(TOUR_START_EVENT, handleTourStart)
      window.removeEventListener(TOUR_END_EVENT, handleTourEnd)
    }
  }, [applyBrandColor, enabled, refreshStatus])

  useEffect(() => {
    if (!enabled) return

    let cancelled = false
    let instance: Checklist | null = null

    async function setup() {
      const { checklist } = await import("driver.js/checklist")

      if (cancelled) return

      const saved = readChecklistDone(userId)
      let status: OnboardingChecklistStatus | null = null

      try {
        const result = await getChecklistStatus()

        if (result.ok && result.data) status = result.data
      } catch {
        // Sin API se usa el estado local y se permite completar a mano.
      }

      if (cancelled) return

      lastRefreshRef.current = Date.now()
      statusRef.current = status

      const created = status?.organizationCreatedAt
        ? new Date(status.organizationCreatedAt).getTime()
        : Number.NaN
      const isRecent =
        Number.isNaN(created) ||
        Date.now() - created < NEW_ACCOUNT_WINDOW_MS
      const needsOnboarding =
        !status || !status.hasCategories || !status.hasArticles

      if (!isRecent && !needsOnboarding) return

      const installable =
        (window.matchMedia("(max-width: 1023px)").matches ||
          Boolean(window.__pwaInstallPrompt) ||
          readIos()) &&
        !readStandalone()

      const completed = new Set(saved)

      if (status?.hasCategories && status.hasArticles) {
        completed.add(ONBOARDING_CHECKLIST_ITEMS.categoryArticle)
      }
      if (status?.hasTeam) {
        completed.add(ONBOARDING_CHECKLIST_ITEMS.team)
      }
      if (readStandalone()) {
        completed.add(ONBOARDING_CHECKLIST_ITEMS.installApp)
      }

      const items: ChecklistItem[] = [
        {
          id: ONBOARDING_CHECKLIST_ITEMS.categoryArticle,
          title: "Crea tu categoría y primer artículo",
          description: "Crea una categoría y el artículo que venderás en el POS.",
          action: (_item, { checklist: current }) => {
            startedFromChecklistRef.current = true
            current.close()
            window.dispatchEvent(
              new Event(START_FIRST_ARTICLE_TOUR_EVENT)
            )
          },
          completeWhen: () =>
            Boolean(
              statusRef.current?.hasCategories &&
                statusRef.current?.hasArticles
            ),
        },
      ]

      if (posEnabled) {
        items.push({
          id: ONBOARDING_CHECKLIST_ITEMS.posCheckout,
          title: "Revisa los métodos de pago en el POS",
          description:
            "Abre una cuenta de prueba y revisa los métodos de pago sin cobrar.",
          action: (_item, { checklist: current }) => {
            current.close()
            router.push("/pos")
          },
          completeWhen: () =>
            readChecklistDone(userId).includes(
              ONBOARDING_CHECKLIST_ITEMS.posCheckout
            ),
        })
      }

      if (installable) {
        items.push({
          id: ONBOARDING_CHECKLIST_ITEMS.installApp,
          title: "Instala Mishef",
          description: "Ábrela como app y conserva comandas sin conexión.",
          action: (_item, { checklist: current }) => {
            current.close()
            window.dispatchEvent(new Event(INSTALL_REQUEST_EVENT))
          },
          completeWhen: () => installedRef.current || readStandalone(),
        })
      }

      if (teamEnabled) {
        items.push({
          id: ONBOARDING_CHECKLIST_ITEMS.team,
          title: "Invita a tu equipo",
          description: "Agrega meseros, cajeros o cocina.",
          action: (_item, { checklist: current }) => {
            current.close()
            router.push("/users")
          },
          completeWhen: () => Boolean(statusRef.current?.hasTeam),
        })
      }

      if (items.length === 0) return

      if (items.every((item) => completed.has(item.id))) {
        completedRef.current = true
        return
      }

      instance = checklist({
        id: "primeros-pasos",
        title: "Primeros pasos",
        description: "Termina esto para dejar tu negocio listo.",
        launcherText: "Primeros pasos",
        progressText: "{{done}} de {{total}} completados",
        launcherProgressText: "{{done}}/{{total}}",
        completeTitle: "¡Todo listo!",
        completeDescription: "Ya puedes operar tu negocio en Mishef.",
        completeLauncherText: "Todo listo",
        position: "bottom-right",
        className: "np-checklist",
        allowManualComplete: true,
        completed: [...completed],
        items,
        onProgress: (progress) => {
          writeChecklistDone(userId, progress.completed)
        },
        onComplete: ({ checklist: current }) => {
          completedRef.current = true
          toast.success("¡Primeros pasos completados!")
          window.setTimeout(() => current.hide(), 3000)
        },
        onEvent: (event) => {
          if (event.type === "shown") {
            applyBrandColor()
            void refreshStatus()
          }

          if (event.type === "opened") {
            void refreshStatus()
          }
        },
      })

      checklistRef.current = instance

      if (!isOperationalRoute(window.location.pathname)) {
        instance.show()
        applyBrandColor()
      }
    }

    void setup()

    return () => {
      cancelled = true
      checklistRef.current?.hide()
      checklistRef.current = null
    }
  }, [
    applyBrandColor,
    enabled,
    posEnabled,
    refreshStatus,
    router,
    teamEnabled,
    userId,
  ])

  // Al cambiar de pantalla puede haber cambiado el estado real (por ejemplo,
  // una invitación enviada desde /users). Refrescar mantiene el contador al día.
  useEffect(() => {
    if (!enabled || completedRef.current || !checklistRef.current) return
    void refreshStatus()
  }, [enabled, pathname, refreshStatus])

  // En POS y Cocina no se muestra el launcher, pero el componente sigue
  // montado para escuchar `np:pos-checkout-viewed`.
  useEffect(() => {
    const current = checklistRef.current

    if (!current) return

    if (isOperationalRoute(pathname)) {
      current.hide()
      return
    }

    if (completedRef.current) return

    const progress = current.getProgress()

    if (progress.done >= progress.total) {
      completedRef.current = true
      return
    }

    if (!current.isVisible()) {
      current.show()
      applyBrandColor()
    }
  }, [applyBrandColor, pathname])

  return null
}
