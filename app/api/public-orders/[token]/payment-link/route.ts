import { NextResponse, type NextRequest } from "next/server"

import { API_BASE_URL } from "@/lib/api-base"

const SERVER_API_URL = process.env.API_URL ?? API_BASE_URL

/**
 * Genera un link de pago de Mercado Pago para una comanda pública.
 *
 * El token público identifica el pedido; no se reenvían cookies del personal.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params
  const headers = new Headers({ "content-type": "application/json" })
  headers.set(
    "origin",
    process.env.WEB_ORIGIN ?? request.nextUrl.origin ?? "http://localhost:3000"
  )

  try {
    const response = await fetch(
      `${SERVER_API_URL}/public/orders/${encodeURIComponent(token)}/payment-link`,
      { method: "POST", headers, cache: "no-store" }
    )
    const data = await response.json().catch(() => null)
    return NextResponse.json(data, { status: response.status })
  } catch {
    return NextResponse.json(
      { message: "No se pudo generar el link de pago" },
      { status: 502 }
    )
  }
}
