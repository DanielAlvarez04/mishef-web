"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import type { Checklist, ChecklistItem } from "driver.js/checklist"

import "driver.js/dist/driver.css"
import "driver.js/dist/checklist.css"
import "./setup-checklist.css"

import { Confetti } from "@/components/onboarding/confetti"
import {
  consumeOnboardingReset,
  markChecklistDone,
  ONBOARDING_CHECKLIST_ITEMS,
  readChecklistDone,
  resetChecklistDone,
  writeChecklistDone,
} from "@/lib/onboarding-checklist"
import {
  ARTICLE_TOUR_READY_EVENT,
  POS_ORDER_PAID_EVENT,
  PRESENTATIONS_TOUR_READY_EVENT,
  START_FIRST_ARTICLE_TOUR_EVENT,
  START_POS_TOUR_EVENT,
  START_PRESENTATIONS_TOUR_EVENT,
  START_USER_TOUR_EVENT,
  TOUR_END_EVENT,
  TOUR_START_EVENT,
  USER_TOUR_READY_EVENT,
} from "@/lib/tour-events"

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
 * Cuatro escenarios guiados: artículo, presentaciones, pedido completo y
 * usuario. Cada item se completa con el evento del tour, no con datos que ya
 * existan, para que el escenario se pueda repetir.
 */
export function SetupChecklist({
  enabled,
  userId,
  posEnabled = true,
  userEnabled = true,
}: {
  enabled: boolean
  userId: string
  posEnabled?: boolean
  userEnabled?: boolean
}) {
  const pathname = usePathname()
  const router = useRouter()
  const checklistRef = useRef<Checklist | null>(null)
  const startedFromChecklistRef = useRef(false)
  const [celebrate, setCelebrate] = useState(false)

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

  // Los tours publican su resultado; el checklist solo persiste el id.
  useEffect(() => {
    if (!enabled) return

    const complete = (id: string) => {
      markChecklistDone(userId, id)
      checklistRef.current?.complete(id)
    }

    const handlers: Array<[string, () => void]> = [
      [
        ARTICLE_TOUR_READY_EVENT,
        () => complete(ONBOARDING_CHECKLIST_ITEMS.article),
      ],
      [
        PRESENTATIONS_TOUR_READY_EVENT,
        () => complete(ONBOARDING_CHECKLIST_ITEMS.presentations),
      ],
      [POS_ORDER_PAID_EVENT, () => complete(ONBOARDING_CHECKLIST_ITEMS.posOrder)],
      [USER_TOUR_READY_EVENT, () => complete(ONBOARDING_CHECKLIST_ITEMS.user)],
    ]

    for (const [event, handler] of handlers) {
      window.addEventListener(event, handler)
    }

    return () => {
      for (const [event, handler] of handlers) {
        window.removeEventListener(event, handler)
      }
    }
  }, [enabled, userId])

  useEffect(() => {
    if (!enabled) return

    const handleTourStart = () => {
      checklistRef.current?.close()
    }

    const handleTourEnd = () => {
      const openAfter = startedFromChecklistRef.current
      startedFromChecklistRef.current = false

      const current = checklistRef.current

      if (!current) return
      if (isOperationalRoute(window.location.pathname)) return

      if (!current.isVisible()) {
        current.show()
        applyBrandColor()
      }

      if (openAfter) current.open()
    }

    window.addEventListener(TOUR_START_EVENT, handleTourStart)
    window.addEventListener(TOUR_END_EVENT, handleTourEnd)

    return () => {
      window.removeEventListener(TOUR_START_EVENT, handleTourStart)
      window.removeEventListener(TOUR_END_EVENT, handleTourEnd)
    }
  }, [applyBrandColor, enabled])

  useEffect(() => {
    if (!enabled) return

    let cancelled = false
    let instance: Checklist | null = null

    async function setup() {
      // Se lee antes de cualquier await: el tour puede limpiar la URL al
      // arrancar y no queremos perder el reinicio.
      const reset = consumeOnboardingReset()

      if (reset) resetChecklistDone(userId)

      const { checklist } = await import("driver.js/checklist")

      if (cancelled) return

      const saved = readChecklistDone(userId)
      const items: ChecklistItem[] = [
        {
          id: ONBOARDING_CHECKLIST_ITEMS.article,
          title: "Crea el artículo Enchiladas verdes",
          description: "Crea la categoría y el artículo.",
          action: (_item, { checklist: current }) => {
            startedFromChecklistRef.current = true
            current.close()
            window.dispatchEvent(
              new Event(START_FIRST_ARTICLE_TOUR_EVENT)
            )
          },
          completeWhen: () =>
            readChecklistDone(userId).includes(
              ONBOARDING_CHECKLIST_ITEMS.article
            ),
        },
        {
          id: ONBOARDING_CHECKLIST_ITEMS.presentations,
          title: "Agrega las presentaciones",
          description: "Renómbralo a Enchiladas y agrega verdes y suizas.",
          action: (_item, { checklist: current }) => {
            startedFromChecklistRef.current = true
            current.close()
            router.push("/catalog")
            window.setTimeout(() => {
              window.dispatchEvent(
                new Event(START_PRESENTATIONS_TOUR_EVENT)
              )
            }, 500)
          },
          completeWhen: () =>
            readChecklistDone(userId).includes(
              ONBOARDING_CHECKLIST_ITEMS.presentations
            ),
        },
      ]

      if (posEnabled) {
        items.push({
          id: ONBOARDING_CHECKLIST_ITEMS.posOrder,
          title: "Cobra un pedido completo",
          description: "Abre caja y cobra ambas presentaciones.",
          action: (_item, { checklist: current }) => {
            startedFromChecklistRef.current = true
            current.close()
            router.push("/pos")
            window.setTimeout(() => {
              window.dispatchEvent(new Event(START_POS_TOUR_EVENT))
            }, 500)
          },
          completeWhen: () =>
            readChecklistDone(userId).includes(
              ONBOARDING_CHECKLIST_ITEMS.posOrder
            ),
        })
      }

      if (userEnabled) {
        items.push({
          id: ONBOARDING_CHECKLIST_ITEMS.user,
          title: "Crea un usuario cajero/mesero",
          description: "Con contraseña y ambos roles.",
          action: (_item, { checklist: current }) => {
            startedFromChecklistRef.current = true
            current.close()
            router.push("/users")
            window.setTimeout(() => {
              window.dispatchEvent(new Event(START_USER_TOUR_EVENT))
            }, 500)
          },
          completeWhen: () =>
            readChecklistDone(userId).includes(
              ONBOARDING_CHECKLIST_ITEMS.user
            ),
        })
      }

      if (items.length === 0) return

      instance = checklist({
        id: "primeros-pasos",
        title: "Primeros pasos",
        description: "Completa los cuatro escenarios.",
        launcherText: "Primeros pasos",
        progressText: "{{done}} de {{total}} completados",
        launcherProgressText: "{{done}}/{{total}}",
        completeTitle: "¡Todo listo! 🎉",
        completeDescription: "Tu negocio está listo para operar.",
        completeLauncherText: "Todo listo",
        position: "bottom-right",
        className: "np-checklist checklist-celebration",
        allowManualComplete: true,
        completed: saved,
        items,
        onProgress: (progress) => {
          writeChecklistDone(userId, progress.completed)
        },
        onComplete: () => {
          setCelebrate(true)
        },
        onEvent: (event) => {
          if (event.type === "shown" || event.type === "opened") {
            applyBrandColor()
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
    router,
    userEnabled,
    userId,
  ])

  useEffect(() => {
    const current = checklistRef.current

    if (!current) return

    if (isOperationalRoute(pathname)) {
      current.hide()
      return
    }

    if (!current.isVisible()) {
      current.show()
      applyBrandColor()
    }
  }, [applyBrandColor, pathname])

  return celebrate ? <Confetti /> : null
}
