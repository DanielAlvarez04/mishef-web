import { NextResponse, type NextRequest } from "next/server"

import { API_BASE_URL } from "@/lib/api-base"

const SERVER_API_URL = process.env.API_URL ?? API_BASE_URL

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== "object") {
    return NextResponse.json({ message: "Solicitud inválida" }, { status: 400 })
  }

  const headers = new Headers({ "content-type": "application/json" })
  headers.set(
    "origin",
    process.env.WEB_ORIGIN ?? request.nextUrl.origin ?? "http://localhost:3000"
  )

  const cookie = request.headers.get("cookie")
  if (cookie) headers.set("cookie", cookie)

  try {
    const response = await fetch(`${SERVER_API_URL}/public/orders`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
    })
    const data = await response.json().catch(() => null)
    return NextResponse.json(data, { status: response.status })
  } catch {
    return NextResponse.json(
      { message: "No se pudo enviar la comanda" },
      { status: 502 }
    )
  }
}
