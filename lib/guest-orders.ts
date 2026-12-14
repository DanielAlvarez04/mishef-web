export const GUEST_ORDERS_COOKIE = "np_guest_orders"
export const GUEST_ORDERS_MAX = 20

/** Tokens guardados en este navegador, del más reciente al más antiguo. */
export function parseGuestOrderTokens(value?: string | null): string[] {
  if (!value) return []

  try {
    const parsed = JSON.parse(value)
    if (!Array.isArray(parsed)) return []

    return [
      ...new Set(
        parsed.filter(
          (token): token is string =>
            typeof token === "string" && token.trim().length > 0
        )
      ),
    ].slice(0, GUEST_ORDERS_MAX)
  } catch {
    return []
  }
}

/** Agrega un token al inicio, sin duplicados y con tope. */
export function addGuestOrderToken(tokens: string[], token: string): string[] {
  return [token, ...tokens.filter((item) => item !== token)].slice(
    0,
    GUEST_ORDERS_MAX
  )
}
