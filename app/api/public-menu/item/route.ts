import { NextResponse, type NextRequest } from "next/server"

import { API_BASE_URL } from "@/lib/api-base"

const SERVER_API_URL = process.env.API_URL ?? API_BASE_URL

export async function GET(request: NextRequest) {
  const itemId = request.nextUrl.searchParams.get("itemId")
  if (!itemId) {
    return NextResponse.json({ message: "Falta el artículo" }, { status: 400 })
  }

  const query = new URLSearchParams({ itemId })
  const slug = request.headers.get("x-tenant")?.trim().toLowerCase()
  const host = request.headers.get("x-tenant-domain")?.trim().toLowerCase()
  if (slug) query.set("slug", slug)
  else if (host) query.set("host", host)

  try {
    const response = await fetch(
      `${SERVER_API_URL}/public/menu/items/${encodeURIComponent(itemId)}?${query.toString()}`,
      { cache: "no-store" }
    )
    const data = await response.json().catch(() => null)
    return NextResponse.json(data, { status: response.status })
  } catch {
    return NextResponse.json(
      { message: "No se pudo cargar el artículo" },
      { status: 502 }
    )
  }
}
