/**
 * Eventos compartidos por el tour, el checklist y el aviso de instalación.
 *
 * Vive en un módulo sin React para que cualquier componente cliente (o el
 * diálogo de instalación) pueda coordinarse sin acoplarse al tour.
 */

export const FIRST_ARTICLE_TOUR_PARAM = "primer-articulo"

export const TOUR_START_EVENT = "np:tour-started"
export const TOUR_END_EVENT = "np:tour-ended"
export const START_FIRST_ARTICLE_TOUR_EVENT = "np:start-first-article-tour"
export const INSTALL_REQUEST_EVENT = "np:install-request"
export const POS_CHECKOUT_VIEWED_EVENT = "np:pos-checkout-viewed"

/** driver.js marca `<body>` con `driver-active` mientras hay un tour. */
export function isTourActive(): boolean {
  return (
    typeof document !== "undefined" &&
    document.body.classList.contains("driver-active")
  )
}

/** El tour está pendiente en la URL, aunque todavía no haya arrancado. */
export function hasFirstArticleTourParam(): boolean {
  if (typeof window === "undefined") return false

  return (
    new URLSearchParams(window.location.search).get("tour") ===
    FIRST_ARTICLE_TOUR_PARAM
  )
}

export function announceTourStart() {
  if (typeof window === "undefined") return
  window.dispatchEvent(new Event(TOUR_START_EVENT))
}

export function announceTourEnd() {
  if (typeof window === "undefined") return
  window.dispatchEvent(new Event(TOUR_END_EVENT))
}
