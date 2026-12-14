import { NextResponse, type NextRequest } from "next/server"

import { API_BASE_URL } from "@/lib/api-base"

const SERVER_API_URL = process.env.API_URL ?? API_BASE_URL

export const dynamic = "force-dynamic"

/** Proxy SSE del seguimiento de un pedido público. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params

  try {
    const response = await fetch(
      `${SERVER_API_URL}/public/orders/${encodeURIComponent(token)}/stream`,
      {
        headers: { accept: "text/event-stream" },
        cache: "no-store",
      }
    )

    if (!response.ok || !response.body) {
      return NextResponse.json(
        { message: "El seguimiento en tiempo real no está disponible" },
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
      { message: "No se pudo conectar con el seguimiento" },
      { status: 502 }
    )
  }
}
