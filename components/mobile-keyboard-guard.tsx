"use client"

import * as React from "react"

const KEYBOARD_DELAY_MS = 300
const VISIBILITY_MARGIN = 24

function isEditable(target: EventTarget | null): target is HTMLElement {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target instanceof HTMLTextAreaElement) return true
  if (!(target instanceof HTMLInputElement)) return false

  return ![
    "button",
    "checkbox",
    "color",
    "file",
    "hidden",
    "radio",
    "range",
    "reset",
    "submit",
  ].includes(target.type)
}

/**
 * Ajusta la app cuando el teclado virtual se abre en teléfono o tablet.
 *
 * - Publica el alto y desplazamiento del `visualViewport` en variables CSS.
 * - Desplaza el campo enfocado para que no quede detrás del teclado ni del
 *   borde inferior del diálogo.
 */
export function MobileKeyboardGuard() {
  React.useEffect(() => {
    let focused: HTMLElement | null = null
    let timer: number | undefined
    let frame = 0

    const root = document.documentElement
    const viewport = window.visualViewport

    const isMobileViewport = () =>
      window.matchMedia("(pointer: coarse)").matches || window.innerWidth <= 1024

    const clearViewport = () => {
      root.removeAttribute("data-keyboard-open")
      root.style.removeProperty("--app-vvh")
      root.style.removeProperty("--app-vv-top")
    }

    const syncViewport = () => {
      if (!isMobileViewport()) {
        clearViewport()
        return
      }

      const height = viewport?.height ?? window.innerHeight
      const top = viewport?.offsetTop ?? 0

      root.style.setProperty("--app-vvh", `${height}px`)
      root.style.setProperty("--app-vv-top", `${top}px`)
      root.setAttribute("data-keyboard-open", "")
    }

    const reveal = () => {
      if (
        !focused ||
        document.activeElement !== focused ||
        !focused.isConnected
      ) {
        return
      }

      const height = viewport?.height ?? window.innerHeight
      const top = viewport?.offsetTop ?? 0
      const rect = focused.getBoundingClientRect()

      if (
        rect.top >= top + VISIBILITY_MARGIN &&
        rect.bottom <= top + height - VISIBILITY_MARGIN
      ) {
        return
      }

      focused.scrollIntoView({ block: "center", inline: "nearest" })
    }

    const scheduleReveal = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(reveal)
      }, KEYBOARD_DELAY_MS)
    }

    const onFocusIn = (event: FocusEvent) => {
      if (!isMobileViewport() || !isEditable(event.target)) return

      focused = event.target
      syncViewport()
      scheduleReveal()
    }

    const onFocusOut = () => {
      window.setTimeout(() => {
        if (isEditable(document.activeElement)) return

        focused = null
        clearViewport()
      }, 0)
    }

    const onViewportChange = () => {
      if (!focused) return

      syncViewport()
      scheduleReveal()
    }

    document.addEventListener("focusin", onFocusIn)
    document.addEventListener("focusout", onFocusOut)
    window.addEventListener("resize", onViewportChange)
    viewport?.addEventListener("resize", onViewportChange)
    viewport?.addEventListener("scroll", onViewportChange)

    return () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
      document.removeEventListener("focusin", onFocusIn)
      document.removeEventListener("focusout", onFocusOut)
      window.removeEventListener("resize", onViewportChange)
      viewport?.removeEventListener("resize", onViewportChange)
      viewport?.removeEventListener("scroll", onViewportChange)
      clearViewport()
    }
  }, [])

  return null
}
