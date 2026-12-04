import { apiFetch } from "@/lib/api"

/**
 * Descarga el PDF de un corte de caja.
 *
 * La API arma el PDF desde la foto guardada del corte; aquí solo se reenvía
 * con la sesión de la web para que el navegador pueda descargarlo.
 */
export async function GET(
  _request: Request,
  context: RouteContext<"/api/cash-cuts/[id]/pdf">
) {
  const { id } = await context.params
  const response = await apiFetch(
    `/cash/cuts/${encodeURIComponent(id)}/pdf`
  )

  if (!response.ok) {
    return new Response("No se pudo generar el PDF del corte.", {
      status: response.status,
    })
  }

  const buffer = await response.arrayBuffer()
  const disposition =
    response.headers.get("content-disposition") ??
    `attachment; filename="corte-${id}.pdf"`

  return new Response(buffer, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": disposition,
    },
  })
}
