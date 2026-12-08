/**
 * Eventos compartidos por los tours, el checklist y el aviso de instalación.
 *
 * Vive en un módulo sin React para que cualquier componente cliente (o el
 * diálogo de instalación) pueda coordinarse sin acoplarse al tour.
 */

export const FIRST_ARTICLE_TOUR_PARAM = "primer-articulo"

export const TOUR_START_EVENT = "np:tour-started"
export const TOUR_END_EVENT = "np:tour-ended"
export const START_FIRST_ARTICLE_TOUR_EVENT = "np:start-first-article-tour"
export const START_PRESENTATIONS_TOUR_EVENT = "np:start-presentations-tour"
export const START_POS_TOUR_EVENT = "np:start-pos-tour"
export const START_USER_TOUR_EVENT = "np:start-user-tour"

export const INSTALL_REQUEST_EVENT = "np:install-request"
export const POS_CHECKOUT_VIEWED_EVENT = "np:pos-checkout-viewed"

/** El artículo de ejemplo se creó correctamente. */
export const ARTICLE_TOUR_READY_EVENT = "np:article-tour-ready"
/** Se guardó la edición con las presentaciones. */
export const ARTICLE_SAVED_EVENT = "np:article-saved"
export const PRESENTATIONS_TOUR_READY_EVENT = "np:presentations-tour-ready"
/** La caja se abrió desde el diálogo. */
export const CASH_OPENED_EVENT = "np:cash-opened"
/** Se confirmó el pago completo del pedido del tour. */
export const POS_ORDER_PAID_EVENT = "np:pos-order-paid"
/** Se creó el usuario del equipo. */
export const USER_TOUR_READY_EVENT = "np:user-tour-ready"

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
