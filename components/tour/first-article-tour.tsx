"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import type { Driver, DriveStep, PopoverDOM } from "driver.js"

import "driver.js/dist/driver.css"
import "./first-article-tour.css"

import { useSidebar } from "@/components/ui/sidebar"

const TOUR_PARAM = "primer-articulo"

type TourStepData = {
  id: string
  page?: string
  prev?: string | (() => string)
  next?: string
  choice?: boolean
}

const NAV_CATALOG = '[data-nav-url="/catalog"]'
const NAV_SETTINGS = '[data-nav-url="/settings"]'
const MOBILE_MORE_BOTTOM = '[data-tour="mobile-more-bottom"]'
const MOBILE_MORE_RAIL = '[data-tour="mobile-more-rail"]'
const CATALOG_TABS = '[data-tour="catalog-tabs"]'
const ARTICLE_TAB = '[data-tour="catalog-tab-articles"]'
const CATEGORY_TAB = '[data-tour="catalog-tab-categories"]'
const NEW_PRODUCT = '[data-tour="catalog-new-product"]'
const NEW_CATEGORY = '[data-tour="new-category"]'
const CREATE_CATEGORY = '[data-tour="create-category"]'
const ARTICLE_TYPE = '[data-tour="product-type-article"]'
const ARTICLE_SAVE = '[data-tour="product-save"]'
const CORE_TOGGLE = '[data-tour="core-article-categories-toggle"]'
const SETTINGS_CATALOG_TAB = '[data-tour="settings-tab-catalog"]'
const SELECT_POSITIONER = '[data-slot="select-positioner"]'

function stepData(step: DriveStep): TourStepData | undefined {
  return step.data as TourStepData | undefined
}

function previousId(step: DriveStep): string | undefined {
  const prev = stepData(step)?.prev

  return typeof prev === "function" ? prev() : prev
}

function hasCategories(): boolean {
  return (
    document
      .querySelector('[data-tour="catalog-root"]')
      ?.getAttribute("data-tour-has-categories") === "true"
  )
}

/**
 * Tour de primer artículo.
 *
 * Vive en el layout de la app para sobrevivir a la navegación entre páginas.
 * Arranca solo después de completar el onboarding (`?tour=primer-articulo`) y
 * usa un grafo de pasos con `prev`/`next` explícitos porque tiene dos ramas:
 * crear una categoría propia o activar las categorías core en Configuración.
 */
export function FirstArticleTour({ enabled }: { enabled: boolean }) {
  const router = useRouter()
  const { setOpenMobile } = useSidebar()
  const driverRef = useRef<Driver | null>(null)
  const startedRef = useRef(false)
  const articleEntryRef = useRef("articles-tab-initial")
  const stepsRef = useRef<DriveStep[]>([])

  useEffect(() => {
    if (!enabled) return

    let active = true

    const startTimer = window.setTimeout(() => {
      if (startedRef.current) return

      const params = new URLSearchParams(window.location.search)

      if (
        params.get("tour") !== TOUR_PARAM ||
        window.location.pathname !== "/dashboard"
      ) {
        return
      }

      startedRef.current = true
      void startTour()
    }, 300)

    async function startTour() {
      const { driver } = await import("driver.js")

      if (!active || driverRef.current) return

      const mobile = window.matchMedia("(max-width: 1023px)").matches
      const landscape = window.matchMedia("(orientation: landscape)").matches
      const moreSelector = landscape ? MOBILE_MORE_RAIL : MOBILE_MORE_BOTTOM
      const steps = buildSteps(mobile, moreSelector)
      stepsRef.current = steps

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

        if (data?.page && data.page !== window.location.pathname) {
          router.push(data.page)
        }

        // El Sheet móvil tarda en cerrarse; esperar evita que el overlay tape
        // el botón "Más" durante la animación.
        const delay = data?.id.startsWith("mobile-more") ? 220 : 0

        window.setTimeout(() => driverRef.current?.moveTo(index), delay)
      }

      function markArticleEntry(step: DriveStep) {
        const id = stepData(step)?.id

        if (id?.startsWith("articles-tab")) {
          articleEntryRef.current = id
        }
      }

      function addChoiceButtons(
        popover: PopoverDOM,
        activeStep: DriveStep | undefined,
        mobileTour: boolean,
        navigate: (id: string) => void
      ) {
        if (!activeStep || !stepData(activeStep)?.choice) return

        const wrapper = document.createElement("div")
        wrapper.className = "np-tour-choice"

        const create = document.createElement("button")
        create.type = "button"
        create.className = "np-tour-choice-btn np-tour-choice-primary"
        create.textContent = "Crear mi categoría"
        create.addEventListener("click", () => navigate("create-category-tab"))

        const core = document.createElement("button")
        core.type = "button"
        core.className = "np-tour-choice-btn"
        core.textContent = "Activar categorías core"
        core.addEventListener("click", () =>
          navigate(mobileTour ? "mobile-more-settings" : "nav-settings")
        )

        wrapper.append(create, core)
        popover.description.insertAdjacentElement("afterend", wrapper)
      }

      function buildSteps(
        mobileTour: boolean,
        mobileMoreSelector: string
      ): DriveStep[] {
        const catalogNav = mobileTour ? "mobile-nav-catalog" : "nav-catalog"
        const coreSettingsNav = mobileTour
          ? "mobile-more-settings"
          : "nav-settings"
        const coreBackNav = mobileTour
          ? "mobile-nav-catalog-back"
          : "nav-catalog-back"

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
                "Creamos un producto que puedas vender. Primero te muestro dónde vive el catálogo.",
              showButtons: ["next", "close"],
            },
          },
        ]

        if (mobileTour) {
          steps.push(
            {
              element: mobileMoreSelector,
              advanceOn: "click",
              data: {
                id: "mobile-more",
                page: "/dashboard",
                prev: "welcome",
                next: "mobile-nav-catalog",
              } satisfies TourStepData,
              popover: {
                title: "Abre el menú",
                description:
                  "En el celular, el catálogo está dentro de Más.",
                instruction: "Toca <b>Más</b>.",
                showButtons: ["previous", "close"],
              },
            },
            {
              element: NAV_CATALOG,
              advanceOn: "click",
              data: {
                id: "mobile-nav-catalog",
                page: "/dashboard",
                prev: "mobile-more",
                next: "catalog-arrival",
              } satisfies TourStepData,
              popover: {
                title: "Entra al catálogo",
                description: "",
                instruction: "Toca <b>Catálogo</b>.",
                showButtons: ["previous", "close"],
              },
            }
          )
        } else {
          steps.push({
            element: NAV_CATALOG,
            advanceOn: "click",
            data: {
              id: "nav-catalog",
              page: "/dashboard",
              prev: "welcome",
              next: "catalog-arrival",
            } satisfies TourStepData,
            popover: {
              title: "Entra al catálogo",
              description: "Aquí vas a crear y organizar lo que vendes.",
              instruction: "Toca <b>Catálogo</b> en el menú.",
              showButtons: ["previous", "close"],
            },
          })
        }

        steps.push(
          {
            element: CATALOG_TABS,
            waitForElement: 12000,
            data: {
              id: "catalog-arrival",
              page: "/catalog",
              prev: catalogNav,
            } satisfies TourStepData,
            popover: {
              title: "Este es tu catálogo",
              description:
                "Artículos, recetas, combos y categorías viven aquí. Empecemos por un artículo.",
              onNextClick: () => {
                goTo(hasCategories() ? "articles-tab-initial" : "category-choice")
              },
            },
          },
          {
            data: {
              id: "category-choice",
              page: "/catalog",
              prev: "catalog-arrival",
              choice: true,
            } satisfies TourStepData,
            popover: {
              title: "Antes del artículo, una categoría",
              description:
                "Tu cuenta todavía no tiene categorías de artículos. Puedes crear una propia o activar las categorías core de Mishef.",
              showButtons: ["previous", "close"],
            },
          },
          {
            element: CATEGORY_TAB,
            waitForElement: 4000,
            advanceOn: "click",
            data: {
              id: "create-category-tab",
              page: "/catalog",
              prev: "category-choice",
              next: "create-category-new",
            } satisfies TourStepData,
            popover: {
              title: "Crea una categoría propia",
              description: "",
              instruction: "Entra a la pestaña <b>Categorías</b>.",
              showButtons: ["previous", "close"],
            },
          },
          {
            element: NEW_CATEGORY,
            waitForElement: 4000,
            advanceOn: "click",
            data: {
              id: "create-category-new",
              page: "/catalog",
              prev: "create-category-tab",
              next: "create-category-name",
            } satisfies TourStepData,
            popover: {
              title: "Nueva categoría",
              description: "",
              instruction: "Toca <b>Nueva categoría</b>.",
              showButtons: ["previous", "close"],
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
                !target?.closest(
                  `input, textarea, ${CREATE_CATEGORY}`
                )
              ) {
                return false
              }
            },
            data: {
              id: "create-category-save",
              page: "/catalog",
              prev: "create-category-name",
              next: "articles-tab-create",
            } satisfies TourStepData,
            onHighlighted: (_element, _step, { signal, driver }) => {
              window.addEventListener(
                "np:category-created",
                () => driver.advance(),
                { signal }
              )
            },
            popover: {
              title: "Guarda la categoría",
              description: "",
              instruction: "Toca <b>Crear</b>.",
              showButtons: ["previous", "close"],
            },
          },
          {
            element: ARTICLE_TAB,
            waitForElement: 4000,
            advanceOn: "click",
            data: {
              id: "articles-tab-create",
              page: "/catalog",
              prev: "category-choice",
              next: "new-product",
            } satisfies TourStepData,
            popover: {
              title: "Vamos al artículo",
              description: "",
              instruction: "Entra a la pestaña <b>Artículos</b>.",
              showButtons: ["previous", "close"],
            },
          }
        )

        if (mobileTour) {
          steps.push(
            {
              element: mobileMoreSelector,
              advanceOn: "click",
              data: {
                id: "mobile-more-settings",
                page: "/catalog",
                prev: "category-choice",
                next: "mobile-nav-settings",
              } satisfies TourStepData,
              popover: {
                title: "Abre el menú",
                description: "Configuración también vive dentro de Más.",
                instruction: "Toca <b>Más</b>.",
                showButtons: ["previous", "close"],
              },
            },
            {
              element: NAV_SETTINGS,
              advanceOn: "click",
              data: {
                id: "mobile-nav-settings",
                page: "/catalog",
                prev: "mobile-more-settings",
                next: "settings-catalog-tab",
              } satisfies TourStepData,
              popover: {
                title: "Abre Configuración",
                description: "",
                instruction: "Toca <b>Configuración</b>.",
                showButtons: ["previous", "close"],
              },
            }
          )
        } else {
          steps.push({
            element: NAV_SETTINGS,
            advanceOn: "click",
            data: {
              id: "nav-settings",
              page: "/catalog",
              prev: "category-choice",
              next: "settings-catalog-tab",
            } satisfies TourStepData,
            popover: {
              title: "Activa las categorías core",
              description:
                "Las categorías core de Mishef ya vienen preparadas para un negocio de alimentos.",
              instruction: "Abre <b>Configuración</b>.",
              showButtons: ["previous", "close"],
            },
          })
        }

        steps.push(
          {
            element: SETTINGS_CATALOG_TAB,
            waitForElement: 12000,
            advanceOn: "click",
            data: {
              id: "settings-catalog-tab",
              page: "/settings",
              prev: coreSettingsNav,
              next: "core-categories-toggle",
            } satisfies TourStepData,
            popover: {
              title: "Categorías del catálogo",
              description: "",
              instruction: "Entra a la pestaña <b>Catálogo</b>.",
              showButtons: ["previous", "close"],
            },
          },
          {
            element: CORE_TOGGLE,
            waitForElement: 10000,
            advanceDelay: 500,
            data: {
              id: "core-categories-toggle",
              page: "/settings",
              prev: "settings-catalog-tab",
              next: coreBackNav,
            } satisfies TourStepData,
            onHighlighted: (element, _step, { signal, driver }) => {
              if (element?.getAttribute("aria-checked") === "true") {
                window.setTimeout(() => driver.advance(), 0)
                return
              }

              window.addEventListener(
                "np:core-categories-updated",
                () => driver.advance(),
                { signal }
              )
            },
            popover: {
              title: "Activa las categorías core",
              description:
                "Este switch comparte las categorías de artículos de Mishef con tu negocio.",
              instruction:
                "Activa <b>Categorías de artículos core</b>.",
              showButtons: ["previous", "close"],
            },
          }
        )

        if (mobileTour) {
          steps.push(
            {
              element: mobileMoreSelector,
              advanceOn: "click",
              data: {
                id: "mobile-more-back",
                page: "/settings",
                prev: "settings-catalog-tab",
                next: "mobile-nav-catalog-back",
              } satisfies TourStepData,
              popover: {
                title: "Volvamos al catálogo",
                description: "",
                instruction: "Toca <b>Más</b>.",
                showButtons: ["previous", "close"],
              },
            },
            {
              element: NAV_CATALOG,
              advanceOn: "click",
              data: {
                id: "mobile-nav-catalog-back",
                page: "/settings",
                prev: "mobile-more-back",
                next: "articles-tab-core",
              } satisfies TourStepData,
              popover: {
                title: "Entra al catálogo",
                description: "",
                instruction: "Toca <b>Catálogo</b>.",
                showButtons: ["previous", "close"],
              },
            }
          )
        } else {
          steps.push({
            element: NAV_CATALOG,
            advanceOn: "click",
            data: {
              id: "nav-catalog-back",
              page: "/settings",
              prev: "settings-catalog-tab",
              next: "articles-tab-core",
            } satisfies TourStepData,
            popover: {
              title: "Volvamos al catálogo",
              description: "",
              instruction: "Toca <b>Catálogo</b>.",
              showButtons: ["previous", "close"],
            },
          })
        }

        steps.push(
          {
            element: ARTICLE_TAB,
            waitForElement: 4000,
            advanceOn: "click",
            data: {
              id: "articles-tab-core",
              page: "/catalog",
              prev: "category-choice",
              next: "new-product",
            } satisfies TourStepData,
            popover: {
              title: "Vamos al artículo",
              description: "",
              instruction: "Entra a la pestaña <b>Artículos</b>.",
              showButtons: ["previous", "close"],
            },
          },
          {
            element: ARTICLE_TAB,
            waitForElement: 4000,
            advanceOn: "click",
            data: {
              id: "articles-tab-initial",
              page: "/catalog",
              prev: "catalog-arrival",
              next: "new-product",
            } satisfies TourStepData,
            popover: {
              title: "Empecemos por un artículo",
              description: "",
              instruction: "Entra a la pestaña <b>Artículos</b>.",
              showButtons: ["previous", "close"],
            },
          },
          {
            element: NEW_PRODUCT,
            waitForElement: 6000,
            advanceOn: "click",
            data: {
              id: "new-product",
              page: "/catalog",
              prev: () => articleEntryRef.current,
              next: "product-type",
            } satisfies TourStepData,
            popover: {
              title: "Crea tu artículo",
              description: "",
              instruction: "Toca <b>Nuevo producto</b>.",
              showButtons: ["previous", "close"],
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
            data: {
              id: "product-name",
              page: "/catalog",
              prev: "product-type",
              next: "product-price",
            } satisfies TourStepData,
            popover: {
              title: "Ponle nombre",
              description: "Escribe el nombre como lo verá el cliente.",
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
              description:
                "Escribe el precio final con IVA incluido. Puedes cambiarlo después.",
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
                () => driver.advance(),
                { signal }
              )
            },
            popover: {
              title: "Clasifícalo",
              description:
                "La categoría es obligatoria para guardar el artículo.",
              instruction: "Elige una <b>categoría</b>.",
              showButtons: ["previous", "close"],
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
            } satisfies TourStepData,
            onHighlighted: (_element, _step, { signal, driver }) => {
              window.addEventListener(
                "np:article-created",
                () => driver.advance(),
                { signal }
              )
            },
            popover: {
              title: "Guarda tu artículo",
              description:
                "Si falta algún dato, puedes corregirlo antes de guardar.",
              instruction: "Toca <b>Crear artículo</b>.",
              showButtons: ["previous", "close"],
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
        onPopoverRender: (popover, opts) => {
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

            if (primary) popover.wrapper.style.setProperty("--primary", primary)
            if (primaryForeground) {
              popover.wrapper.style.setProperty(
                "--primary-foreground",
                primaryForeground
              )
            }
          }

          const active =
            opts.state.activeStep ??
            (opts.index !== undefined ? steps[opts.index] : undefined)

          addChoiceButtons(popover, active, mobile, goTo)
        },
        onNextClick: (_element, step, { driver: activeDriver }) => {
          markArticleEntry(step)
          const next = stepData(step)?.next

          if (next) {
            goTo(next)
            return
          }

          activeDriver.moveNext()
        },
        onPrevClick: (_element, step, { driver: activeDriver }) => {
          const prev = previousId(step)

          if (prev) {
            goTo(prev)
            return
          }

          activeDriver.movePrevious()
        },
        onElementMissing: (_element, _step, { cause, driver: activeDriver }) => {
          if (cause === "timeout") {
            activeDriver.nudge(
              "No encontré este elemento. Revisa que la página haya cargado."
            )
            return false
          }
        },
        onDestroyed: () => {
          driverRef.current = null
        },
      })

      driverRef.current = instance
      instance.drive()
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname
      )
    }

    return () => {
      active = false
      window.clearTimeout(startTimer)
      driverRef.current?.destroy()
      driverRef.current = null
      startedRef.current = false
    }
  }, [enabled, router, setOpenMobile])

  return null
}
