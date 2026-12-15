import { NextResponse, type NextRequest } from "next/server"

import { API_BASE_URL } from "@/lib/api-base"

const SERVER_API_URL = process.env.API_URL ?? API_BASE_URL

const ACCESS_COOKIE = "np_ct"
const REFRESH_COOKIE = "np_cr"
const ACCESS_MAX_AGE = 15 * 60
const REFRESH_MAX_AGE = 30 * 24 * 60 * 60

interface ExchangePayload {
  accessToken?: string
  refreshToken?: string
}

/**
 * Callback del inicio de sesión con Google para comensales.
 *
 * La API entrega aquí un código temporal firmado tras validar el perfil de
 * Google. Se canjea por los tokens del comensal y se emiten como cookies
 * first-party del host del negocio (`np_ct`/`np_cr`).
 */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code")

  if (!code) {
    return fail(request, "google_failed")
  }

  let response: Response
  try {
    response = await fetch(`${SERVER_API_URL}/public/customer/google/exchange`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin:
          process.env.WEB_ORIGIN ?? request.nextUrl.origin ?? "http://localhost:3000",
      },
      body: JSON.stringify({ code }),
      cache: "no-store",
    })
  } catch {
    return fail(request, "google_failed")
  }

  const data = (await response
    .json()
    .catch(() => null)) as ExchangePayload | null

  if (
    !response.ok ||
    typeof data?.accessToken !== "string" ||
    typeof data?.refreshToken !== "string"
  ) {
    return fail(request, "google_failed")
  }

  const next = NextResponse.redirect(new URL("/mi", requestOrigin(request)))
  const secure = process.env.NODE_ENV === "production"

  next.cookies.set(ACCESS_COOKIE, data.accessToken, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_MAX_AGE,
  })

  next.cookies.set(REFRESH_COOKIE, data.refreshToken, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: REFRESH_MAX_AGE,
  })

  return next
}

function fail(request: NextRequest, reason: string) {
  return NextResponse.redirect(
    new URL(
      `/mi/login?error=${encodeURIComponent(reason)}`,
      requestOrigin(request)
    )
  )
}

/**
 * Origen público de la petición. `request.url` puede venir normalizado como
 * `localhost` en el servidor de desarrollo; el host del negocio llega en
 * `Host`/`X-Forwarded-Host`.
 */
function requestOrigin(request: NextRequest): string {
  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0].trim() ||
    request.headers.get("host") ||
    request.nextUrl.host
  const protocol =
    request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ||
    (request.nextUrl.protocol === "https:" ? "https" : "http")

  return `${protocol}://${host}`
}
