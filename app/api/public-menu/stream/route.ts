import { NextResponse, type NextRequest } from "next/server"

import { API_BASE_URL } from "@/lib/api-base"

const SERVER_API_URL = process.env.API_URL ?? API_BASE_URL

export const dynamic = "force-dynamic"

/** Proxy SSE del menú público para evitar CORS y dominios propios. */
export async function GET(request: NextRequest) {
  const slug =
    request.nextUrl.searchParams.get("slug") ??
    request.headers.get("x-tenant")?.trim()
  const host =
    request.nextUrl.searchParams.get("host") ??
    request.headers.get("x-tenant-domain")?.trim()

  const query = new URLSearchParams()
  if (slug) query.set("slug", slug)
  else if (host) query.set("host", host)
  else return NextResponse.json({ message: "Falta el negocio" }, { status: 400 })

  try {
    const response = await fetch(
      `${SERVER_API_URL}/public/menu/stream?${query.toString()}`,
      {
        headers: { accept: "text/event-stream" },
        cache: "no-store",
      }
    )

    if (!response.ok || !response.body) {
      return NextResponse.json(
        { message: "El menú en tiempo real no está disponible" },
        { status: response.status || 502 }
      )
    }

    return new Response(response.body, {
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
        "x-accel-buffering": "no",
      },
    })
  } catch {
    return NextResponse.json(
      { message: "No se pudo conectar con el menú en tiempo real" },
      { status: 502 }
    )
  }
}
