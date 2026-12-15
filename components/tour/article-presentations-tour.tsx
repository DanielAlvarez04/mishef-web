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
// Base UI pone el `id` en el checkbox oculto del Switch; el elemento visible
// (y clickeable) es el span con role="switch".
const MULTIPLE =
  '[data-tour="product-multiple-toggle"], [data-slot="switch"][aria-labelledby="product-multiple-label"]'
const PRODUCT_NAME = "#product-name"
const SAVE = '[data-tour="product-save"]'

type PresentationTourData = {
  transition?: boolean
  /** Valida el paso actual al pulsar «Siguiente» (no solo Enter). */
  validateNext?: () => string | null
}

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

function searchError(): string | null {
  const input = document.querySelector<HTMLInputElement>(SEARCH)
  const value = input?.value.trim().toLowerCase() ?? ""

  return value.includes("enchiladas verdes")
    ? null
    : "Escribe “Enchiladas verdes” para buscar el artículo.";
}

function productNameError(): string | null {
  const input = document.querySelector<HTMLInputElement>(PRODUCT_NAME)
  const value = input?.value.trim() ?? ""

  return value === "Enchiladas"
    ? null
    : "Escribe exactamente “Enchiladas”.";
}

function presentationNameError(
  index: number,
  expected: string,
  message: string
): string | null {
  const input = document.querySelectorAll<HTMLInputElement>(
    'input[aria-label="Nombre de la presentación"]'
  )[index]
  const value = input?.value.trim().toLowerCase() ?? ""

  return value === expected ? null : message;
}

function firstPriceError(): string | null {
  return priceValue(0) > 0
    ? null
    : "Escribe un precio mayor a 0 para verdes.";
}

function secondPriceError(): string | null {
  const primero = priceValue(0);
  const segundo = priceValue(1);

  return segundo > 0 && primero > 0 && segundo !== primero
    ? null
    : "El precio de suizas debe ser mayor a 0 y distinto al de verdes.";
}

/** Avance por Enter compartido por los pasos de captura del tour. */
function advanceOnEnter(
  validate: () => string | null
): NonNullable<Exclude<DriveStep["advanceOn"], string | string[] | false>> {
  return {
    event: "keydown",
    when: (_element, _step, { event, driver }) => {
      if (!(event instanceof KeyboardEvent) || event.key !== "Enter") {
        return false
      }

      const error = validate();
      if (!error) return true;

      driver.nudge(error);
      return false;
    },
  };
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
          data: { validateNext: searchError } satisfies PresentationTourData,
          popover: {
            title: "Busca el artículo",
            description:
              "Filtra la lista para encontrar el que creaste. <b>Escribe «Enchiladas verdes» y toca Siguiente.</b>",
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
          advanceOn: advanceOnEnter(productNameError),
          data: { validateNext: productNameError } satisfies PresentationTourData,
          popover: {
            title: "Renombra el artículo",
            description:
              "El nombre anterior era temporal. <b>Escribe «Enchiladas» y toca Siguiente o pulsa Enter.</b>",
          },
        },
        {
          element: (() => presentationName(0)) as () => Element,
          waitForElement: 4000,
          focus: "element",
          advanceOn: advanceOnEnter(() =>
            presentationNameError(
              0,
              "verdes",
              "Escribe “verdes” en la primera presentación."
            )
          ),
          data: {
            validateNext: () =>
              presentationNameError(
                0,
                "verdes",
                "Escribe “verdes” en la primera presentación."
              ),
          } satisfies PresentationTourData,
          popover: {
            title: "Presentación verdes",
            description:
              "Escribe <b>verdes</b> y toca Siguiente o pulsa Enter.",
          },
        },
        {
          element: (() => presentationName(1)) as () => Element,
          waitForElement: 4000,
          focus: "element",
          advanceOn: advanceOnEnter(() =>
            presentationNameError(
              1,
              "suizas",
              "Escribe “suizas” en la segunda presentación."
            )
          ),
          data: {
            validateNext: () =>
              presentationNameError(
                1,
                "suizas",
                "Escribe “suizas” en la segunda presentación."
              ),
          } satisfies PresentationTourData,
          popover: {
            title: "Presentación suizas",
            description:
              "Escribe <b>suizas</b> y toca Siguiente o pulsa Enter.",
          },
        },
        {
          element: (() => presentationPrice(0)) as () => Element,
          waitForElement: 4000,
          focus: "element",
          advanceOn: advanceOnEnter(firstPriceError),
          data: { validateNext: firstPriceError } satisfies PresentationTourData,
          popover: {
            title: "Precio de verdes",
            description:
              "Escribe el precio de <b>verdes</b> y toca Siguiente o pulsa Enter.",
          },
        },
        {
          element: (() => presentationPrice(1)) as () => Element,
          waitForElement: 4000,
          focus: "element",
          advanceOn: advanceOnEnter(secondPriceError),
          data: { validateNext: secondPriceError } satisfies PresentationTourData,
          popover: {
            title: "Precio de suizas",
            description:
              "Debe ser distinto al de verdes. Escribe el precio de <b>suizas</b> y toca Siguiente o pulsa Enter.",
          },
        },
        {
          element: SAVE,
          waitForElement: 4000,
          advanceOn: "click",
          data: { transition: true } satisfies PresentationTourData,
          popover: {
            title: "Guarda los cambios",
            description:
              "Renombramos el artículo y agregamos las presentaciones. Toca <b>Guardar artículo</b> o usa Siguiente.",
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
          const data = step.data as PresentationTourData | undefined

          if (data?.validateNext) {
            const error = data.validateNext()

            if (error) {
              activeDriver.nudge(error)
              return
            }

            activeDriver.moveNext()
            return
          }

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
