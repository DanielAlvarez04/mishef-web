import { NextResponse, type NextRequest } from "next/server"

import { API_BASE_URL } from "@/lib/api-base"

const SERVER_API_URL = process.env.API_URL ?? API_BASE_URL

const ACCESS_COOKIE = "np_ct"
const REFRESH_COOKIE = "np_cr"
const ACCESS_MAX_AGE = 15 * 60
const REFRESH_MAX_AGE = 30 * 24 * 60 * 60

const ALLOWED_ACTIONS = new Set([
  "register",
  "login",
  "refresh",
  "logout",
  "forgot-password",
  "reset-password",
  "verify-email",
])

interface AuthPayload {
  accessToken?: string
  refreshToken?: string
  customer?: unknown
  ok?: boolean
  message?: string
}

/**
 * BFF de autenticación de comensales.
 *
 * La API vive en `api.mishef.co`; en un dominio propio las cookies de la API
 * serían third-party. Este handler habla con la API desde el servidor y emite
 * `np_ct`/`np_cr` como cookies first-party del host del negocio.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  const { action } = await context.params

  if (!ALLOWED_ACTIONS.has(action)) {
    return NextResponse.json(
      { message: "Acción no encontrada" },
      { status: 404 }
    )
  }

  const body = await readJson(request)
  if (!body) {
    return NextResponse.json({ message: "Solicitud inválida" }, { status: 400 })
  }

  const slug = request.headers.get("x-tenant")?.trim().toLowerCase() || null
  const host =
    request.headers.get("x-tenant-domain")?.trim().toLowerCase() || null

  const payload: Record<string, unknown> = {
    ...body,
    ...(slug ? { slug } : {}),
    ...(host ? { host } : {}),
  }

  const headers = new Headers({ "content-type": "application/json" })
  headers.set(
    "origin",
    process.env.WEB_ORIGIN ?? request.nextUrl.origin ?? "http://localhost:3000"
  )

  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value
  if (refreshToken) {
    headers.set("cookie", `${REFRESH_COOKIE}=${refreshToken}`)
  }

  let response: Response
  try {
    response = await fetch(`${SERVER_API_URL}/public/customer/${action}`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      cache: "no-store",
    })
  } catch {
    return NextResponse.json(
      { message: "No se pudo contactar con la API" },
      { status: 502 }
    )
  }

  const text = await response.text()
  const data = parseBody<AuthPayload>(text)

  if (!response.ok) {
    return NextResponse.json(
      data ?? { message: "La operación falló" },
      { status: response.status }
    )
  }

  if (action === "logout") {
    const next = NextResponse.json({ ok: true })
    clearCustomerCookies(next)
    return next
  }

  const result: Record<string, unknown> = { ...data }
  const accessToken =
    typeof data?.accessToken === "string" ? data.accessToken : null
  const nextRefresh =
    typeof data?.refreshToken === "string" ? data.refreshToken : null

  delete result.accessToken
  delete result.refreshToken
  delete result.sessionId

  const next = NextResponse.json(result)
  const secure = process.env.NODE_ENV === "production"

  if (accessToken) {
    next.cookies.set(ACCESS_COOKIE, accessToken, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: ACCESS_MAX_AGE,
    })
  }

  if (nextRefresh) {
    next.cookies.set(REFRESH_COOKIE, nextRefresh, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: REFRESH_MAX_AGE,
    })
  }

  return next
}

function clearCustomerCookies(response: NextResponse) {
  const secure = process.env.NODE_ENV === "production"
  response.cookies.set(ACCESS_COOKIE, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  })
  response.cookies.set(REFRESH_COOKIE, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  })
}

async function readJson(request: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const value = (await request.json()) as unknown
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

function parseBody<T>(text: string): T | null {
  if (!text) return null
  try {
    return JSON.parse(text) as T
  } catch {
    return null
  }
}
