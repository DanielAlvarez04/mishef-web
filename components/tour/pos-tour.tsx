"use client"

import { useEffect, useRef } from "react"
import type { Driver, DriveStep, PopoverDOM } from "driver.js"

import "driver.js/dist/driver.css"
import "./first-article-tour.css"

import {
  announceTourEnd,
  announceTourStart,
  CASH_OPENED_EVENT,
  isTourActive,
  POS_ORDER_PAID_EVENT,
  START_POS_TOUR_EVENT,
} from "@/lib/tour-events"

function cashIsOpen(): boolean {
  const target =
    visibleElement('[data-tour="pos-cash"]') ??
    document.querySelector('[data-tour="pos-cash"]')

  return target?.getAttribute('data-open') === 'true'
}

/**
 * Espera a que el POS monte un control de caja visible.
 *
 * El tour arranca al llegar a `/pos`, antes de que termine de cargar el turno.
 * Si se decide en ese momento, `cashIsOpen()` siempre devuelve `false` y el
 * tour se queda esperando «Abrir caja» aunque ya haya una caja abierta.
 */
function waitForCashWidget(timeout = 8000): Promise<void> {
  if (visibleElement('[data-tour="pos-cash"]')) return Promise.resolve()

  return new Promise((resolve) => {
    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      if (
        visibleElement('[data-tour="pos-cash"]') ||
        Date.now() - startedAt >= timeout
      ) {
        window.clearInterval(timer)
        resolve()
      }
    }, 150)
  })
}

/** El POS renderiza algunos controles dos veces (escritorio y móvil). */
function visibleElement(selector: string): Element | null {
  const candidates = Array.from(document.querySelectorAll(selector))

  return (
    candidates.find((element) => {
      const rect = element.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
    }) ?? null
  )
}

function brand(popover: PopoverDOM) {
  const provider = document.querySelector<HTMLElement>(
    '[data-slot="sidebar-wrapper"]'
  )

  if (!provider) return

  const styles = window.getComputedStyle(provider)
  const primary = styles.getPropertyValue("--primary").trim()
  const primaryForeground = styles
    .getPropertyValue("--primary-foreground")
    .trim()

  if (primary) popover.wrapper.style.setProperty("--primary", primary)
  if (primaryForeground) {
    popover.wrapper.style.setProperty("--primary-foreground", primaryForeground)
  }
}

/** Tercer escenario: caja, pedido de mostrador y cobro completo. */
export function PosTour({
  enabled,
  practiceActive,
}: {
  enabled: boolean
  practiceActive: boolean
}) {
  const driverRef = useRef<Driver | null>(null)

  useEffect(() => {
    if (!enabled) return

    let active = true

    async function start() {
      if (!active || driverRef.current || isTourActive()) return

      const { driver } = await import("driver.js")

      if (!active || driverRef.current) return

      await waitForCashWidget()

      if (!active || driverRef.current) return

      // En teléfono y tablet (y en el rango híbrido 1024–1279) la comanda vive
      // en un sheet que se abre con el botón flotante «Ver pedido actual».
      const compactComanda = !window.matchMedia("(min-width: 1280px)").matches

      const steps: DriveStep[] = [
        {
          popover: {
            title: "Modo práctica",
            description: practiceActive
              ? "Mientras esté activo, este pedido y su cobro no cuentan en los reportes. Ahora se desactiva manualmente en Configuración → Negocio."
              : "El modo práctica está desactivado. Este pedido y su cobro sí contarán en los reportes. Puedes activarlo en Configuración → Negocio.",
            showButtons: ["next", "close"],
          },
        },
      ]

      if (!cashIsOpen()) {
        steps.push(
          {
            element: (() =>
              visibleElement(
                '[data-tour="pos-cash"][data-open="false"]'
              )) as () => Element,
            waitForElement: 6000,
            advanceOn: "click",
            popover: {
              title: "Abre la caja",
              description: "Para cobrar necesitas un turno de caja abierto.",
              instruction: "Toca el botón para abrir la caja.",
            },
          },
          {
            element: (() =>
              visibleElement(
                '[data-tour="pos-cash-float"]'
              )) as () => Element,
            waitForElement: 4000,
            popover: {
              title: "Fondo inicial",
              description: "Puede ser 0 o el efectivo con el que empiezas.",
            },
          },
          {
            element: (() =>
              visibleElement(
                '[data-tour="pos-cash-confirm"]'
              )) as () => Element,
            waitForElement: 4000,
            onHighlighted: (_element, _step, { signal, driver: activeDriver }) => {
              window.addEventListener(
                CASH_OPENED_EVENT,
                () => {
                  // Esperar al refresh del POS para que la caja abierta quede
                  // montada antes de mostrar el siguiente paso.
                  window.setTimeout(() => activeDriver.advance(), 350)
                },
                { signal }
              )
            },
            popover: {
              title: "Confirma la caja",
              instruction: "Toca el botón para confirmar la apertura.",
              showButtons: ["previous", "close"],
            },
          }
        )
      }

      steps.push(
        {
          element: (() =>
            visibleElement(
              '[data-tour="pos-channel-COUNTER"]'
            )) as () => Element,
          waitForElement: 8000,
          advanceOn: "click",
          popover: {
            title: "Pedido de mostrador",
            description: "Vamos a simular una venta de mostrador.",
            instruction: "Elige <b>Mostrador</b>.",
          },
        },
        {
          element: (() =>
            visibleElement(
              '[data-pos-item-name="Enchiladas"]'
            )) as () => Element,
          waitForElement: 8000,
          advanceOn: "click",
          popover: {
            title: "Agrega las verdes",
            description: "Primera presentación del pedido.",
            instruction: "Abre <b>Enchiladas</b>.",
          },
        },
        {
          element: (() =>
            visibleElement(
              '[data-tour="pos-variant-verdes"]'
            )) as () => Element,
          waitForElement: 6000,
          advanceOn: "click",
          popover: {
            title: "Presentación verdes",
            instruction: "Elige <b>verdes</b>.",
          },
        },
        {
          element: "#pos-notes",
          waitForElement: 4000,
          advanceOn: {
            event: "keydown",
            when: (element, _step, { event, driver: activeDriver }) => {
              if (!(event instanceof KeyboardEvent) || event.key !== "Enter") {
                return false
              }

              const value =
                element instanceof HTMLTextAreaElement
                  ? element.value.trim()
                  : ""

              if (value.length > 0) return true

              activeDriver.nudge("Escribe un comentario para cocina.")
              return false
            },
          },
          popover: {
            title: "Comentario",
            description: "La cocina verá esta nota.",
            instruction: "Escribe un comentario y pulsa Enter.",
          },
        },
        {
          element: '[data-tour="pos-add-item"]',
          waitForElement: 4000,
          advanceOn: "click",
          popover: {
            title: "Añade a la comanda",
            instruction: "Toca <b>Añadir a la comanda</b>.",
          },
        },
        {
          element: (() =>
            visibleElement(
              '[data-pos-item-name="Enchiladas"]'
            )) as () => Element,
          waitForElement: 6000,
          advanceOn: "click",
          popover: {
            title: "Agrega las suizas",
            instruction: "Abre <b>Enchiladas</b> otra vez.",
          },
        },
        {
          element: (() =>
            visibleElement(
              '[data-tour="pos-variant-suizas"]'
            )) as () => Element,
          waitForElement: 6000,
          advanceOn: "click",
          popover: {
            title: "Presentación suizas",
            instruction: "Elige <b>suizas</b>.",
          },
        },
        {
          element: "#pos-notes",
          waitForElement: 4000,
          advanceOn: {
            event: "keydown",
            when: (element, _step, { event, driver: activeDriver }) => {
              if (!(event instanceof KeyboardEvent) || event.key !== "Enter") {
                return false
              }

              const value =
                element instanceof HTMLTextAreaElement
                  ? element.value.trim()
                  : ""

              if (value.length > 0) return true

              activeDriver.nudge("Escribe el comentario de suizas.")
              return false
            },
          },
          popover: {
            title: "Comentario de suizas",
            instruction: "Escribe un comentario y pulsa Enter.",
          },
        },
        {
          element: '[data-tour="pos-add-item"]',
          waitForElement: 4000,
          advanceOn: "click",
          popover: {
            title: "Añade las suizas",
            instruction: "Toca <b>Añadir a la comanda</b>.",
          },
        },
        ...(compactComanda
          ? [
              {
                element: (() =>
                  visibleElement(
                    '[data-tour="pos-open-comanda"]'
                  )) as () => Element,
                waitForElement: 8000,
                advanceOn: "click",
                popover: {
                  title: "Abre tu pedido",
                  description:
                    "Aquí revisas la comanda completa y pasas al cobro.",
                  instruction: "Toca <b>Pedido</b> o <b>Ver pedido actual</b>.",
                },
              },
            ]
          : []),
        {
          element: (() =>
            visibleElement('[data-tour="pos-send"]')) as () => Element,
          waitForElement: 8000,
          advanceOn: "click",
          popover: {
            title: "Cobra y envía",
            description: "Primero se envía la comanda y luego se abre el cobro.",
            instruction: "Toca <b>Cobrar y enviar</b>.",
          },
        },
        {
          element: '[data-tour="pos-charge-continue"]',
          waitForElement: 8000,
          advanceOn: "click",
          popover: {
            title: "Continúa al pago",
            instruction: "Toca <b>Continuar</b>.",
          },
        },
        {
          element: '[data-tour="pos-method-CASH"]',
          waitForElement: 4000,
          advanceOn: "click",
          popover: {
            title: "Pago en efectivo",
            instruction: "Elige <b>Efectivo</b>.",
          },
        },
        {
          element: '[data-tour="pos-pay-confirm"]',
          waitForElement: 4000,
          onHighlighted: (_element, _step, { signal, driver: activeDriver }) => {
            window.addEventListener(
              POS_ORDER_PAID_EVENT,
              () => activeDriver.destroy(),
              { signal }
            )
          },
          popover: {
            title: "Cobra el pedido",
            description: "El pedido debe quedar pagado por completo.",
            instruction: "Toca <b>Cobrar y confirmar</b>.",
            showButtons: ["previous", "close"],
          },
        }
      )

      document.body.dataset.posTour = "true"

      const instance = driver({
        steps,
        popoverClass: "np-tour",
        showProgress: false,
        animate: true,
        duration: 300,
        overlayOpacity: 0.58,
        stagePadding: 7,
        stageRadius: 12,
        smoothScroll: true,
        allowClose: true,
        overlayClickBehavior: "none",
        waitForElement: 6000,
        nextBtnText: "Siguiente",
        prevBtnText: "Anterior",
        doneBtnText: "Terminar",
        closeBtnLabel: "Cerrar",
        onPopoverRender: brand,
        onDestroyed: () => {
          delete document.body.dataset.posTour
          driverRef.current = null
          announceTourEnd()
        },
      })

      driverRef.current = instance
      instance.drive()
      announceTourStart()
    }

    const handleStart = () => {
      void start()
    }

    window.addEventListener(START_POS_TOUR_EVENT, handleStart)

    return () => {
      active = false
      window.removeEventListener(START_POS_TOUR_EVENT, handleStart)
      driverRef.current?.destroy()
      driverRef.current = null
      delete document.body.dataset.posTour
    }
  }, [enabled, practiceActive])

  return null
}
