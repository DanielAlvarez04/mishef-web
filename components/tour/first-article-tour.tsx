"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import type { Driver, DriveStep, PopoverDOM } from "driver.js"

import "driver.js/dist/driver.css"
import "./first-article-tour.css"

import { useSidebar } from "@/components/ui/sidebar"
import {
  announceTourEnd,
  announceTourStart,
  ARTICLE_TOUR_READY_EVENT,
  FIRST_ARTICLE_TOUR_PARAM,
  START_FIRST_ARTICLE_TOUR_EVENT,
} from "@/lib/tour-events"

type TourStepData = {
  id: string
  page?: string
  prev?: string | (() => string)
  next?: string
  /**
   * El botón «Siguiente» ejecuta la acción resaltada en vez de saltar el paso.
   * - `click`: hace clic en el elemento y avanza con su listener.
   * - `wait`: hace clic y espera el evento de la app (guardar, seleccionar).
   */
  action?: "click" | "wait"
}

const NAV_CATALOG = '[data-nav-url="/catalog"]'
const MOBILE_MORE = '[data-tour="mobile-more"]'
const CATALOG_TABS = '[data-tour="catalog-tabs"]'
const ARTICLE_TAB = '[data-tour="catalog-tab-articles"]'
const CATEGORY_TAB = '[data-tour="catalog-tab-categories"]'
const NEW_PRODUCT = '[data-tour="catalog-new-product"]'
const NEW_CATEGORY = '[data-tour="new-category"]'
const CREATE_CATEGORY = '[data-tour="create-category"]'
const ARTICLE_TYPE = '[data-tour="product-type-article"]'
const ARTICLE_SAVE = '[data-tour="product-save"]'
const SELECT_POSITIONER = '[data-slot="select-positioner"]'

function stepData(step: DriveStep): TourStepData | undefined {
  return step.data as TourStepData | undefined
}

function previousId(step: DriveStep): string | undefined {
  const prev = stepData(step)?.prev

  return typeof prev === "function" ? prev() : prev
}

/**
 * El botón «Más» existe dos veces (barra inferior y riel horizontal). Solo uno
 * está visible según la orientación, así que driver.js recibe una función que
 * resuelve el que realmente se puede tocar.
 */
function visibleMobileMore(): Element | null {
  const buttons = Array.from(document.querySelectorAll(MOBILE_MORE))

  return (
    buttons.find((button) => {
      if (!(button instanceof HTMLElement)) return false

      const style = window.getComputedStyle(button)

      if (style.display === "none" || style.visibility === "hidden") {
        return false
      }

      // Un ancestro con `display: none` deja el botón sin caja.
      const rect = button.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
    }) ?? null
  )
}

function mobileMoreElement(): Element {
  return visibleMobileMore() ?? document.body
}

function hasSelectedCategory(): boolean {
  return (
    document.querySelector(
      '[data-tour="product-category"][data-tour-has-value="true"]'
    ) !== null
  )
}

/**
 * Error de validación del nombre del artículo del tour.
 *
 * Devuelve `null` cuando el valor es válido. Se comparte entre Enter y el
 * botón «Siguiente» para que ambos funcionen igual en tablet y teléfono.
 */
function productNameError(): string | null {
  const input = document.querySelector<HTMLInputElement>("#product-name")
  const value = input?.value.trim() ?? ""

  return value === "Enchiladas verdes"
    ? null
    : "Escribe exactamente “Enchiladas verdes”.";
}

function clearTourParam() {
  const url = new URL(window.location.href)

  if (!url.searchParams.has("tour")) return

  url.searchParams.delete("tour")
  window.history.replaceState(
    window.history.state,
    "",
    `${url.pathname}${url.search}${url.hash}`
  )
}

/**
 * Tour de primer artículo.
 *
 * Vive en el layout de la app para sobrevivir a la navegación entre páginas.
 * Arranca solo después de completar el onboarding (`?tour=primer-articulo`) o
 * cuando el checklist dispara `np:start-first-article-tour`.
 *
 * El flujo es lineal: primero se crea una categoría propia (obligatoria para
 * guardar artículos) y después el artículo. Ya no existen las categorías core
 * de artículos.
 */
export function FirstArticleTour({
  enabled,
  pricesIncludeTax = true,
}: {
  enabled: boolean
  pricesIncludeTax?: boolean
}) {
  const router = useRouter()
  const { setOpenMobile } = useSidebar()
  const driverRef = useRef<Driver | null>(null)
  const startedRef = useRef(false)
  const startingRef = useRef(false)
  /** Evita que un clic programático del botón «Siguiente» se confunda con un
   * avance disparado por la propia acción de la app. */
  const externalAdvanceRef = useRef(false)
  /** Evita que el respaldo de «Siguiente» avance dos veces si el clic sí
   * disparó el listener del elemento. */
  const advanceInProgressRef = useRef(false)

  useEffect(() => {
    if (!enabled) return

    let active = true

    const startTimer = window.setTimeout(() => {
      if (startedRef.current || driverRef.current || startingRef.current) return

      const params = new URLSearchParams(window.location.search)

      if (
        params.get("tour") !== FIRST_ARTICLE_TOUR_PARAM ||
        window.location.pathname !== "/dashboard"
      ) {
        return
      }

      void startTour()
    }, 300)

    async function startTour() {
      if (!active || driverRef.current || startingRef.current) return

      startingRef.current = true
      startedRef.current = true

      try {
        const { driver } = await import("driver.js")

        if (!active || driverRef.current) return

        const mobile = window.matchMedia("(max-width: 1023px)").matches
        const steps = buildSteps(mobile)

        function goTo(id: string) {
          const index = steps.findIndex(
            (candidate) => stepData(candidate)?.id === id
          )

          if (index < 0) return

          const target = steps[index]
          const data = stepData(target)

          if (data?.id.startsWith("mobile-more")) {
            setOpenMobile(false)
          }

          if (data?.id.startsWith("mobile-nav-")) {
            setOpenMobile(true)
          }

          // El Sheet móvil tarda en abrir/cerrar. Esperar evita que el overlay
          // tape el botón o que el highlight se posicione antes de tiempo.
          const delay = data?.id.startsWith("mobile-more")
            ? 220
            : data?.id.startsWith("mobile-nav-")
              ? 260
              : 0

          window.setTimeout(() => driverRef.current?.moveTo(index), delay)
        }

        /**
         * Avanza al siguiente paso del grafo. Si el siguiente vive en otra
         * página, la abre; así «Siguiente» funciona sin depender del clic.
         */
        function advanceToNext(step: DriveStep, activeDriver: Driver) {
          const next = stepData(step)?.next

          if (!next) {
            activeDriver.moveNext()
            return
          }

          const nextStep = steps.find(
            (candidate) => stepData(candidate)?.id === next
          )
          const nextData = nextStep ? stepData(nextStep) : undefined

          if (nextData?.page && nextData.page !== window.location.pathname) {
            router.push(nextData.page)
          }

          goTo(next)
        }

        /**
         * Los eventos de la app (categoría creada, artículo guardado, categoría
         * elegida) avanzan el tour sin que el botón «Siguiente» vuelva a hacer
         * clic en la acción.
         */
        function advanceFromEvent(activeDriver: Driver) {
          externalAdvanceRef.current = true
          activeDriver.advance()
        }

        function buildSteps(mobileTour: boolean): DriveStep[] {
          const steps: DriveStep[] = [
            {
              data: {
                id: "welcome",
                page: "/dashboard",
                next: mobileTour ? "mobile-more" : "nav-catalog",
              } satisfies TourStepData,
              popover: {
                title: "Vamos a crear un artículo",
                description:
                  "Primero creamos la categoría que lo clasifica y luego el artículo. Al final podrás venderlo en el POS.",
                showButtons: ["next", "close"],
              },
            },
          ]

          if (mobileTour) {
            steps.push(
              {
                element: mobileMoreElement,
                data: {
                  id: "mobile-more",
                  page: "/dashboard",
                  prev: "welcome",
                  next: "mobile-nav-catalog",
                  action: "click",
                } satisfies TourStepData,
                onHighlighted: (element, _step, { signal, driver }) => {
                  element?.addEventListener(
                    "click",
                    () => advanceFromEvent(driver),
                    { signal }
                  )
                },
                popover: {
                  title: "Abre el menú",
                  description:
                    "En el celular, el catálogo está dentro de Más. Puedes tocar <b>Más</b> o usar Siguiente.",
                  showButtons: ["previous", "next", "close"],
                },
              },
              {
                element: NAV_CATALOG,
                data: {
                  id: "mobile-nav-catalog",
                  page: "/dashboard",
                  prev: "mobile-more",
                  next: "catalog-arrival",
                  action: "click",
                } satisfies TourStepData,
                onHighlighted: (element, _step, { signal, driver }) => {
                  element?.addEventListener(
                    "click",
                    () => advanceFromEvent(driver),
                    { signal }
                  )
                },
                popover: {
                  title: "Entra al catálogo",
                  description:
                    "Toca <b>Catálogo</b> o usa Siguiente para continuar.",
                  showButtons: ["previous", "next", "close"],
                },
              }
            )
          } else {
            steps.push({
              element: NAV_CATALOG,
              data: {
                id: "nav-catalog",
                page: "/dashboard",
                prev: "welcome",
                next: "catalog-arrival",
                action: "click",
              } satisfies TourStepData,
              onHighlighted: (element, _step, { signal, driver }) => {
                element?.addEventListener(
                  "click",
                  () => advanceFromEvent(driver),
                  { signal }
                )
              },
              popover: {
                title: "Entra al catálogo",
                description:
                  "Aquí vas a crear y organizar lo que vendes. Toca <b>Catálogo</b> o usa Siguiente.",
                showButtons: ["previous", "next", "close"],
              },
            })
          }

          steps.push(
            {
              element: CATALOG_TABS,
              waitForElement: 20000,
              data: {
                id: "catalog-arrival",
                page: "/catalog",
                prev: mobileTour ? "mobile-nav-catalog" : "nav-catalog",
                next: "category-intro",
              } satisfies TourStepData,
              popover: {
                title: "Este es tu catálogo",
                description:
                  "Artículos, recetas, combos y categorías viven aquí. Empecemos por la categoría y el artículo.",
              },
            },
            {
              data: {
                id: "category-intro",
                page: "/catalog",
                prev: "catalog-arrival",
                next: "create-category-tab",
              } satisfies TourStepData,
              popover: {
                title: "Crea la categoría",
                description:
                  "Cada artículo necesita una categoría. Vamos a crear una nueva para tu primer artículo.",
              },
            },
            {
              element: CATEGORY_TAB,
              waitForElement: 4000,
              data: {
                id: "create-category-tab",
                page: "/catalog",
                prev: "category-intro",
                next: "create-category-new",
                action: "click",
              } satisfies TourStepData,
              onHighlighted: (element, _step, { signal, driver }) => {
                element?.addEventListener(
                  "click",
                  () => advanceFromEvent(driver),
                  { signal }
                )
              },
              popover: {
                title: "Crea una categoría propia",
                description:
                  "Entra a la pestaña <b>Categorías</b> o usa Siguiente.",
                showButtons: ["previous", "next", "close"],
              },
            },
            {
              element: NEW_CATEGORY,
              waitForElement: 4000,
              data: {
                id: "create-category-new",
                page: "/catalog",
                prev: "create-category-tab",
                next: "create-category-name",
                action: "click",
              } satisfies TourStepData,
              onHighlighted: (element, _step, { signal, driver }) => {
                element?.addEventListener(
                  "click",
                  () => advanceFromEvent(driver),
                  { signal }
                )
              },
              popover: {
                title: "Nueva categoría",
                description:
                  "Toca <b>Nueva categoría</b> o usa Siguiente.",
                showButtons: ["previous", "next", "close"],
              },
            },
            {
              element: "#category-name",
              waitForElement: 4000,
              focus: "element",
              data: {
                id: "create-category-name",
                page: "/catalog",
                prev: "create-category-new",
                next: "create-category-save",
              } satisfies TourStepData,
              popover: {
                title: "Nómbrala",
                description:
                  "Elige un nombre corto, por ejemplo Bebidas, Platillos o Postres.",
                showButtons: ["next", "close"],
                side: "top",
              },
            },
            {
              element: CREATE_CATEGORY,
              waitForElement: 4000,
              allowedElements: '[data-slot="dialog-content"]',
              advanceDelay: 500,
              onInteraction: (_element, _step, { event, region }) => {
                if (region !== "allowed") return

                const target =
                  event.target instanceof Element ? event.target : null

                if (
                  !target?.closest(`input, textarea, ${CREATE_CATEGORY}`)
                ) {
                  return false
                }
              },
              data: {
                id: "create-category-save",
                page: "/catalog",
                prev: "create-category-name",
                next: "articles-tab-create",
                action: "wait",
              } satisfies TourStepData,
              onHighlighted: (_element, _step, { signal, driver }) => {
                window.addEventListener(
                  "np:category-created",
                  () => advanceFromEvent(driver),
                  { signal }
                )
              },
              popover: {
                title: "Guarda la categoría",
                description: "",
                instruction: "Toca <b>Crear</b>.",
                showButtons: ["previous", "next", "close"],
              },
            },
            {
              element: ARTICLE_TAB,
              waitForElement: 4000,
              data: {
                id: "articles-tab-create",
                page: "/catalog",
                prev: "category-intro",
                next: "new-product",
                action: "click",
              } satisfies TourStepData,
              onHighlighted: (element, _step, { signal, driver }) => {
                element?.addEventListener(
                  "click",
                  () => advanceFromEvent(driver),
                  { signal }
                )
              },
              popover: {
                title: "Vamos al artículo",
                description:
                  "Entra a la pestaña <b>Artículos</b> o usa Siguiente.",
                showButtons: ["previous", "next", "close"],
              },
            },
            {
              element: NEW_PRODUCT,
              waitForElement: 6000,
              data: {
                id: "new-product",
                page: "/catalog",
                prev: "articles-tab-create",
                next: "product-type",
                action: "click",
              } satisfies TourStepData,
              onHighlighted: (element, _step, { signal, driver }) => {
                element?.addEventListener(
                  "click",
                  () => advanceFromEvent(driver),
                  { signal }
                )
              },
              popover: {
                title: "Crea tu artículo",
                description:
                  "Toca <b>Nuevo producto</b> o usa Siguiente.",
                showButtons: ["previous", "next", "close"],
              },
            },
            {
              element: ARTICLE_TYPE,
              waitForElement: 8000,
              disableActiveInteraction: "clicks",
              data: {
                id: "product-type",
                page: "/catalog",
                prev: "new-product",
                next: "product-name",
              } satisfies TourStepData,
              popover: {
                title: "Tipo: Artículo",
                description:
                  "Déjalo en Artículo. Así se vende en el POS y aparece en el menú.",
                showButtons: ["next", "close"],
              },
            },
            {
              element: "#product-name",
              waitForElement: 4000,
              focus: "element",
              advanceOn: {
                event: "keydown",
                when: (_element, _step, { event, driver }) => {
                  if (
                    !(event instanceof KeyboardEvent) ||
                    event.key !== "Enter"
                  ) {
                    return false
                  }

                  const error = productNameError()
                  if (!error) return true

                  driver.nudge(error)
                  return false
                },
              },
              data: {
                id: "product-name",
                page: "/catalog",
                prev: "product-type",
                next: "product-price",
              } satisfies TourStepData,
              popover: {
                title: "Ponle nombre",
                description:
                  "Escribe el nombre como lo verá el cliente. <b>Escribe «Enchiladas verdes» y toca Siguiente o pulsa Enter.</b>",
                side: "top",
              },
            },
            {
              element: "#product-price",
              waitForElement: 4000,
              focus: "element",
              data: {
                id: "product-price",
                page: "/catalog",
                prev: "product-name",
                next: "product-category",
              } satisfies TourStepData,
              popover: {
                title: "Define el precio",
                description: pricesIncludeTax
                  ? "Escribe el precio final con IVA incluido. Puedes cambiarlo después."
                  : "Escribe el precio sin impuesto; el impuesto se suma al cobrar. Puedes cambiarlo después.",
                side: "top",
              },
            },
            {
              element: "#product-category",
              waitForElement: 4000,
              allowedElements: SELECT_POSITIONER,
              data: {
                id: "product-category",
                page: "/catalog",
                prev: "product-price",
                next: "product-save",
                action: "wait",
              } satisfies TourStepData,
              onHighlighted: (_element, _step, { signal, driver, state }) => {
                const popover = state.popover?.wrapper

                // Mientras el desplegable de categorías está abierto, ocultamos
                // el popover para que no tape la lista en PC, tablet o móvil.
                const syncPopover = () => {
                  if (!popover) return

                  const next = document.querySelector(SELECT_POSITIONER)
                    ? "hidden"
                    : ""

                  if (popover.style.visibility !== next) {
                    popover.style.visibility = next
                  }
                }

                const observer = new MutationObserver(syncPopover)
                observer.observe(document.body, {
                  childList: true,
                  subtree: true,
                })
                syncPopover()
                signal?.addEventListener("abort", () => observer.disconnect())

                window.addEventListener(
                  "np:product-category-selected",
                  () => advanceFromEvent(driver),
                  { signal }
                )
              },
              popover: {
                title: "Clasifícalo",
                description:
                  "La categoría es obligatoria para guardar el artículo.",
                instruction: "Elige una <b>categoría</b>.",
                showButtons: ["previous", "next", "close"],
                side: "top",
                align: "center",
                popoverClass: "np-tour np-tour-category",
              },
            },
            {
              element: ARTICLE_SAVE,
              waitForElement: 4000,
              allowedElements: [
                '[data-slot="dialog-content"]',
                SELECT_POSITIONER,
              ],
              advanceDelay: 600,
              onInteraction: (_element, _step, { event, region }) => {
                if (region !== "allowed") return

                const target =
                  event.target instanceof Element ? event.target : null

                if (
                  !target?.closest(
                    `input, textarea, [data-slot="select-trigger"], [data-slot="select-content"], ${ARTICLE_SAVE}`
                  )
                ) {
                  return false
                }
              },
              data: {
                id: "product-save",
                page: "/catalog",
                prev: "product-category",
                next: "article-created",
                action: "wait",
              } satisfies TourStepData,
              onHighlighted: (_element, _step, { signal, driver }) => {
                window.addEventListener(
                  "np:article-created",
                  () => {
                    window.dispatchEvent(new Event(ARTICLE_TOUR_READY_EVENT))
                    advanceFromEvent(driver)
                  },
                  { signal }
                )
              },
              popover: {
                title: "Guarda tu artículo",
                description:
                  "Si falta algún dato, puedes corregirlo antes de guardar.",
                instruction: "Toca <b>Crear artículo</b>.",
                showButtons: ["previous", "next", "close"],
              },
            },
            {
              data: {
                id: "article-created",
                page: "/catalog",
                prev: "product-save",
              } satisfies TourStepData,
              popover: {
                title: "¡Listo!",
                description:
                  "Tu artículo ya está en el catálogo. Ahora puedes venderlo desde el POS.",
                showButtons: ["next", "close"],
                doneBtnText: "Terminar",
              },
            }
          )

          return steps
        }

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
          onPopoverRender: (popover: PopoverDOM) => {
            // El popover vive en <body>, fuera del contenedor que aplica el
            // color de marca del negocio. Copiamos esas variables para que el
            // tour use el mismo primario que el resto de la app.
            const provider = document.querySelector<HTMLElement>(
              '[data-slot="sidebar-wrapper"]'
            )

            if (provider) {
              const styles = window.getComputedStyle(provider)
              const primary = styles.getPropertyValue("--primary").trim()
              const primaryForeground = styles
                .getPropertyValue("--primary-foreground")
                .trim()

              if (primary) {
                popover.wrapper.style.setProperty("--primary", primary)
              }
              if (primaryForeground) {
                popover.wrapper.style.setProperty(
                  "--primary-foreground",
                  primaryForeground
                )
              }
            }
          },
          onNextClick: (_element, step, { driver: activeDriver }) => {
            const data = stepData(step)

            // Pasos de captura: «Siguiente» valida igual que la tecla Enter.
            if (data?.id === "product-name") {
              const error = productNameError()

              if (error) {
                activeDriver.nudge(error)
                return
              }

              advanceToNext(step, activeDriver)
              return
            }

            if (data?.action) {
              // El avance viene de la acción de la app o del clic del propio
              // elemento: ya se ejecutó, toca mover el tour.
              if (externalAdvanceRef.current) {
                externalAdvanceRef.current = false
                advanceInProgressRef.current = true
                advanceToNext(step, activeDriver)
                return
              }

              // Si la categoría ya está elegida, no hay nada que validar.
              if (
                data.id === "product-category" &&
                hasSelectedCategory()
              ) {
                advanceToNext(step, activeDriver)
                return
              }

              // «Siguiente» ejecuta la acción resaltada (abrir menú, cambiar
              // pestaña, abrir diálogo, guardar o abrir el selector).
              const target = activeDriver.getActiveElement()

              if (target instanceof HTMLElement) {
                target.click()
              }

              if (data.action === "click") {
                // Respaldo: si el clic no disparó el listener del elemento,
                // avanzar igualmente. Los pasos `wait` sí esperan la app
                // porque ahí está la validación (guardar/elegir).
                window.setTimeout(() => {
                  if (advanceInProgressRef.current) {
                    advanceInProgressRef.current = false
                    return
                  }

                  const activeStep = activeDriver.getActiveStep()

                  if (!activeStep || stepData(activeStep)?.id !== data.id) {
                    return
                  }

                  advanceToNext(step, activeDriver)
                }, 400)
                return
              }

              // Sin objetivo no hay validación posible: no bloquear el avance.
              if (!(target instanceof HTMLElement)) {
                advanceToNext(step, activeDriver)
              }

              return
            }

            advanceToNext(step, activeDriver)
          },
          onDeselected: () => {
            externalAdvanceRef.current = false
            advanceInProgressRef.current = false
          },
          onPrevClick: (_element, step, { driver: activeDriver }) => {
            const prev = previousId(step)

            if (prev) {
              goTo(prev)
              return
            }

            activeDriver.movePrevious()
          },
          onElementMissing: (
            _element,
            _step,
            { cause, driver: activeDriver }
          ) => {
            if (cause === "timeout") {
              activeDriver.nudge(
                "No encontré este elemento. Revisa que la página haya cargado."
              )
              return false
            }
          },
          onDestroyed: () => {
            externalAdvanceRef.current = false
            advanceInProgressRef.current = false
            driverRef.current = null
            startingRef.current = false
            announceTourEnd()
          },
        })

        driverRef.current = instance
        startingRef.current = false
        instance.drive()
        announceTourStart()
        clearTourParam()
      } finally {
        startingRef.current = false
      }
    }

    function handleManualStart() {
      if (!active || driverRef.current || startingRef.current) return

      startedRef.current = true

      if (window.location.pathname !== "/dashboard") {
        router.push("/dashboard")
        window.setTimeout(() => {
          void startTour()
        }, 250)
        return
      }

      void startTour()
    }

    window.addEventListener(START_FIRST_ARTICLE_TOUR_EVENT, handleManualStart)

    return () => {
      active = false
      window.clearTimeout(startTimer)
      window.removeEventListener(
        START_FIRST_ARTICLE_TOUR_EVENT,
        handleManualStart
      )
      driverRef.current?.destroy()
      driverRef.current = null
      startingRef.current = false
      startedRef.current = false
      externalAdvanceRef.current = false
      advanceInProgressRef.current = false
    }
  }, [enabled, pricesIncludeTax, router, setOpenMobile])

  return null
}
