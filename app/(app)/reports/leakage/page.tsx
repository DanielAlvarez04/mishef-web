import { redirect } from "next/navigation"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

/** Fuga interna ahora vive como pestaña dentro de /reports. */
export default async function LeakagePage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const params = await searchParams
  const raw = Array.isArray(params.days) ? params.days[0] : params.days
  const parsed = Number(raw)
  const days = [7, 30, 90].includes(parsed) ? parsed : 30

  redirect(`/reports?tab=leakage&days=${days}`)
}
