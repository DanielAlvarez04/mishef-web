"use client"

import { useEffect, useRef } from "react"
import type { Driver, DriveStep, PopoverDOM } from "driver.js"

import "driver.js/dist/driver.css"
import "./first-article-tour.css"

import {
  announceTourEnd,
  announceTourStart,
  isTourActive,
  START_USER_TOUR_EVENT,
  USER_TOUR_READY_EVENT,
} from "@/lib/tour-events"

function hasRole(role: "CASHIER" | "WAITER"): boolean {
  return (
    document.querySelector(`[data-tour="role-${role}"][data-checked]`) !== null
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

/** Cuarto escenario: crear un usuario cajero/mesero con contraseña. */
export function UserCreateTour({ enabled }: { enabled: boolean }) {
  const driverRef = useRef<Driver | null>(null)

  useEffect(() => {
    if (!enabled) return

    let active = true

    async function start() {
      if (!active || driverRef.current || isTourActive()) return

      const { driver } = await import("driver.js")

      if (!active || driverRef.current) return

      const steps: DriveStep[] = [
        {
          element: '[data-tour="users-create"]',
          data: { transition: true },
          onHighlighted: (element, _step, { signal, driver }) => {
            element?.addEventListener("click", () => driver.moveNext(), {
              signal,
            })
          },
          popover: {
            title: "Crea tu usuario",
            description:
              "Necesitarás una cuenta de cajero o mesero. Toca <b>Añadir usuario</b> o usa Siguiente.",
          },
        },
        {
          element: "#new-name",
          waitForElement: 4000,
          advanceOn: {
            event: "change",
            when: (element, _step, { driver: activeDriver }) => {
              const value =
                element instanceof HTMLInputElement
                  ? element.value.trim()
                  : ""

              if (value.length >= 2) return true

              activeDriver.nudge("Escribe el nombre y sal del campo.")
              return false
            },
          },
          popover: {
            title: "Nombre",
            instruction: "Escribe el nombre y sal del campo.",
          },
        },
        {
          element: "#new-surname",
          waitForElement: 4000,
          advanceOn: {
            event: "change",
            when: (element, _step, { driver: activeDriver }) => {
              const value =
                element instanceof HTMLInputElement
                  ? element.value.trim()
                  : ""

              if (value.length >= 2) return true

              activeDriver.nudge("Escribe el apellido y sal del campo.")
              return false
            },
          },
          popover: {
            title: "Apellido",
            instruction: "Escribe el apellido y sal del campo.",
          },
        },
        {
          element: "#new-username",
          waitForElement: 4000,
          popover: {
            title: "Usuario",
            description:
              "Puedes aceptar el usuario sugerido o escribir otro disponible.",
          },
        },
        {
          element: "#new-branch",
          waitForElement: 2000,
          skipMissingElement: true,
          allowedElements: '[data-slot="select-positioner"]',
          popover: {
            title: "Sucursal",
            description: "Elige la sucursal a la que pertenecerá.",
          },
        },
        {
          element: '[data-tour="user-roles"]',
          waitForElement: 4000,
          popover: {
            title: "Roles",
            description:
              "Marca <b>Cajero</b> y <b>Mesero</b> y luego usa Siguiente.",
          },
        },
        {
          element: "#new-email",
          waitForElement: 4000,
          popover: {
            title: "Sin correo",
            description:
              "Déjalo vacío para crear la contraseña aquí mismo.",
          },
        },
        {
          element: "#new-password",
          waitForElement: 4000,
          advanceOn: {
            event: "input",
            when: (element) => {
              const value =
                element instanceof HTMLInputElement ? element.value : ""

              return value.length >= 8
            },
          },
          popover: {
            title: "Contraseña",
            instruction:
              "Escribe una contraseña de mínimo 8 caracteres.",
          },
        },
        {
          element: '[data-tour="user-create-submit"]',
          waitForElement: 4000,
          onInteraction: (_element, _step, { region, driver: activeDriver }) => {
            if (region !== "element") return
            if (hasRole("CASHIER") && hasRole("WAITER")) return

            activeDriver.nudge("Marca Cajero y Mesero antes de crear.")
            return false
          },
          onHighlighted: (_element, _step, { signal, driver: activeDriver }) => {
            window.addEventListener(
              USER_TOUR_READY_EVENT,
              () => activeDriver.destroy(),
              { signal }
            )
          },
          popover: {
            title: "Crea el usuario",
            description: "Se creará con los roles y la contraseña indicados.",
            instruction: "Toca <b>Crear usuario</b>.",
            showButtons: ["previous", "close"],
          },
        },
      ]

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

    window.addEventListener(START_USER_TOUR_EVENT, handleStart)

    return () => {
      active = false
      window.removeEventListener(START_USER_TOUR_EVENT, handleStart)
      driverRef.current?.destroy()
      driverRef.current = null
    }
  }, [enabled])

  return null
}
