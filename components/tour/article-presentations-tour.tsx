"use client"

import { useEffect, useRef } from "react"
import type { Driver, DriveStep, PopoverDOM } from "driver.js"

import "driver.js/dist/driver.css"
import "./first-article-tour.css"

import {
  announceTourEnd,
  announceTourStart,
  ARTICLE_SAVED_EVENT,
  isTourActive,
  PRESENTATIONS_TOUR_READY_EVENT,
  START_PRESENTATIONS_TOUR_EVENT,
} from "@/lib/tour-events"

const ARTICLES_TAB = '[data-tour="catalog-tab-articles"]'
const SEARCH = "#articles-search"
const EDIT_ARTICLE = 'button[aria-label="Editar Enchiladas verdes"]'
const MULTIPLE = "#product-multiple"
const PRODUCT_NAME = "#product-name"
const SAVE = '[data-tour="product-save"]'

function presentationName(index: number): Element | null {
  return (
    document.querySelectorAll(
      'input[aria-label="Nombre de la presentación"]'
    )[index] ?? null
  )
}

function presentationPrice(index: number): Element | null {
  return (
    document.querySelectorAll(
      'input[aria-label="Precio de la presentación"]'
    )[index] ?? null
  )
}

function priceValue(index: number): number {
  const input = document.querySelectorAll<HTMLInputElement>(
    'input[aria-label="Precio de la presentación"]'
  )[index]

  return Number(input?.value ?? 0)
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

/**
 * Segundo escenario: editar «Enchiladas verdes», activar presentaciones y
 * dejarlo como «Enchiladas» con las presentaciones verdes y suizas.
 */
export function ArticlePresentationsTour({ enabled }: { enabled: boolean }) {
  const driverRef = useRef<Driver | null>(null)
  const savedHandlerRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (!enabled) return

    let active = true
    let instance: Driver | null = null

    async function start() {
      if (!active || driverRef.current || isTourActive()) return

      const { driver } = await import("driver.js")

      if (!active || driverRef.current) return

      const steps: DriveStep[] = [
        {
          element: ARTICLES_TAB,
          data: { transition: true },
          onHighlighted: (element, _step, { signal, driver }) => {
            element?.addEventListener("click", () => driver.moveNext(), {
              signal,
            })
          },
          popover: {
            title: "Entra a Artículos",
            description:
              "Vamos a editar el artículo que creaste. Toca <b>Artículos</b> o usa Siguiente.",
          },
        },
        {
          element: SEARCH,
          waitForElement: 4000,
          advanceOn: {
            event: "input",
            when: (element) => {
              const value =
                element instanceof HTMLInputElement
                  ? element.value.trim().toLowerCase()
                  : ""

              return value.includes("enchiladas verdes")
            },
          },
          popover: {
            title: "Busca el artículo",
            description: "Filtra la lista para encontrar el que creaste.",
            instruction: "Escribe <b>Enchiladas verdes</b>.",
          },
        },
        {
          element: EDIT_ARTICLE,
          waitForElement: 4000,
          data: { transition: true },
          onHighlighted: (element, _step, { signal, driver }) => {
            element?.addEventListener("click", () => driver.moveNext(), {
              signal,
            })
          },
          popover: {
            title: "Edita el artículo",
            description:
              "Vamos a cambiarle el nombre y agregar presentaciones. Toca <b>Enchiladas verdes</b> o usa Siguiente.",
          },
        },
        {
          element: MULTIPLE,
          waitForElement: 6000,
          data: { transition: true },
          onHighlighted: (element, _step, { signal, driver }) => {
            element?.addEventListener("click", () => driver.moveNext(), {
              signal,
            })
          },
          popover: {
            title: "Activa las presentaciones",
            description:
              "Así podrás vender verdes y suizas por separado. Activa <b>Múltiples presentaciones</b> o usa Siguiente.",
          },
        },
        {
          element: PRODUCT_NAME,
          waitForElement: 4000,
          focus: "element",
          advanceOn: {
            event: "keydown",
            when: (element, _step, { event, driver: activeDriver }) => {
              if (!(event instanceof KeyboardEvent) || event.key !== "Enter") {
                return false
              }

              const value =
                element instanceof HTMLInputElement
                  ? element.value.trim()
                  : ""

              if (value === "Enchiladas") return true

              activeDriver.nudge("Escribe exactamente “Enchiladas”.")
              return false
            },
          },
          popover: {
            title: "Renombra el artículo",
            description: "El nombre anterior era temporal.",
            instruction: "Escribe <b>Enchiladas</b> y pulsa Enter.",
          },
        },
        {
          element: (() => presentationName(0)) as () => Element,
          waitForElement: 4000,
          focus: "element",
          advanceOn: {
            event: "keydown",
            when: (element, _step, { event, driver: activeDriver }) => {
              if (!(event instanceof KeyboardEvent) || event.key !== "Enter") {
                return false
              }

              const value =
                element instanceof HTMLInputElement
                  ? element.value.trim().toLowerCase()
                  : ""

              if (value === "verdes") return true

              activeDriver.nudge("Escribe “verdes” en la primera presentación.")
              return false
            },
          },
          popover: {
            title: "Presentación verdes",
            instruction: "Escribe <b>verdes</b> y pulsa Enter.",
          },
        },
        {
          element: (() => presentationName(1)) as () => Element,
          waitForElement: 4000,
          focus: "element",
          advanceOn: {
            event: "keydown",
            when: (element, _step, { event, driver: activeDriver }) => {
              if (!(event instanceof KeyboardEvent) || event.key !== "Enter") {
                return false
              }

              const value =
                element instanceof HTMLInputElement
                  ? element.value.trim().toLowerCase()
                  : ""

              if (value === "suizas") return true

              activeDriver.nudge("Escribe “suizas” en la segunda presentación.")
              return false
            },
          },
          popover: {
            title: "Presentación suizas",
            instruction: "Escribe <b>suizas</b> y pulsa Enter.",
          },
        },
        {
          element: (() => presentationPrice(0)) as () => Element,
          waitForElement: 4000,
          advanceOn: {
            event: "blur",
            when: (_element, _step, { driver: activeDriver }) => {
              if (priceValue(0) > 0) return true

              activeDriver.nudge("Escribe un precio mayor a 0 para verdes.")
              return false
            },
          },
          popover: {
            title: "Precio de verdes",
            description: "Escribe el precio y sal del campo.",
            instruction: "Escribe el precio de <b>verdes</b> y sal del campo.",
          },
        },
        {
          element: (() => presentationPrice(1)) as () => Element,
          waitForElement: 4000,
          advanceOn: {
            event: "blur",
            when: (_element, _step, { driver: activeDriver }) => {
              const primero = priceValue(0)
              const segundo = priceValue(1)

              if (segundo > 0 && primero > 0 && segundo !== primero) {
                return true
              }

              activeDriver.nudge(
                "El precio de suizas debe ser mayor a 0 y distinto al de verdes."
              )
              return false
            },
          },
          popover: {
            title: "Precio de suizas",
            description: "Debe ser distinto al de verdes.",
            instruction: "Escribe el precio de <b>suizas</b> y sal del campo.",
          },
        },
        {
          element: SAVE,
          waitForElement: 4000,
          advanceOn: "click",
          popover: {
            title: "Guarda los cambios",
            description: "Renombramos el artículo y agregamos las presentaciones.",
            instruction: "Toca <b>Guardar artículo</b>.",
          },
        },
        {
          data: { id: "presentations-save-wait" },
          popover: {
            title: "Guardando presentaciones",
            description:
              "Si la app muestra un error, vuelve con Anterior y corrige el campo.",
            showButtons: ["previous", "close"],
          },
        },
      ]

      instance = driver({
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
        onNextClick: (_element, step, { driver: activeDriver }) => {
          const data = step.data as { transition?: boolean } | undefined

          if (!data?.transition) {
            activeDriver.moveNext()
            return
          }

          const target = activeDriver.getActiveElement()

          if (target instanceof HTMLElement) target.click()

          window.setTimeout(() => {
            if (activeDriver.getActiveStep() === step) {
              activeDriver.moveNext()
            }
          }, 400)
        },
        onDestroyed: () => {
          if (savedHandlerRef.current) {
            window.removeEventListener(
              ARTICLE_SAVED_EVENT,
              savedHandlerRef.current
            )
            savedHandlerRef.current = null
          }

          driverRef.current = null
          announceTourEnd()
        },
      })

      driverRef.current = instance

      const handleSaved = () => {
        window.dispatchEvent(new Event(PRESENTATIONS_TOUR_READY_EVENT))
        driverRef.current?.destroy()
      }

      savedHandlerRef.current = handleSaved
      window.addEventListener(ARTICLE_SAVED_EVENT, handleSaved)
      instance.drive()
      announceTourStart()
    }

    const handleStart = () => {
      void start()
    }

    window.addEventListener(START_PRESENTATIONS_TOUR_EVENT, handleStart)

    return () => {
      active = false
      window.removeEventListener(START_PRESENTATIONS_TOUR_EVENT, handleStart)

      if (savedHandlerRef.current) {
        window.removeEventListener(
          ARTICLE_SAVED_EVENT,
          savedHandlerRef.current
        )
        savedHandlerRef.current = null
      }

      driverRef.current?.destroy()
      driverRef.current = null
    }
  }, [enabled])

  return null
}
